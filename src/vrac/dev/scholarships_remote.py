"""Carga administrativa explícita de bolsas no projeto da PoC, em duas etapas."""

import argparse
import json
import tempfile
from pathlib import Path
from uuid import NAMESPACE_URL, UUID, uuid4, uuid5

from psycopg import sql

from vrac.analyses.student_scholarships import (
    ScholarshipExtract,
    base_dimensions,
    catalog_values,
    course_key,
    read_extract,
)
from vrac.db.private_io import create_private_run_directory
from vrac.dev.supabase_migration import PROJECT_REF, ROOT, remote_query

MIGRATION = ROOT / "supabase/migrations/20261123150000_vrac_bolsas_correntes.sql"
KEYS = {"matriculas": "aluno", "populacao": "linha", "movimentos": "linha"}
BLOCK = 600


def _batch(data: ScholarshipExtract) -> UUID:
    return uuid5(NAMESPACE_URL, f"vrac:bolsas-correntes:{data.fingerprint}")


def _literal(value: object) -> str:
    return sql.Literal(value).as_string()


def projection(data: ScholarshipExtract) -> dict[str, list[dict]]:
    batch = str(_batch(data))
    population = []
    for number, (student, row) in enumerate(data.enrollment_rows, 1):
        course, level, sublevel = catalog_values(row)
        population.append(
            {
                "carga": batch,
                "linha": number,
                "aluno": str(student),
                "ch_periodo": course_key(row, "periodo"),
                "ch_cadastro": course_key(row, "cadastro"),
                "dimensoes": base_dimensions(row),
                "curso_codigo": row["curso_codigo_cadastro"],
                "curso_nome": course,
                "hab_codigo": row["habilitacao_codigo_cadastro"],
                "hab_nome": row["habilitacao_cadastro"],
                "nivel": level,
                "subnivel": sublevel,
            }
        )
    return {
        "matriculas": [
            {"carga": batch, "aluno": str(student), "departamento": department}
            for student, department in data.membership.items()
        ],
        "populacao": population,
        "movimentos": [
            {
                "carga": batch,
                "linha": number,
                "aluno": str(row.student),
                "mes": row.month,
                "setor": row.sector,
                "grupo": row.group,
                "tipo": row.kind,
                "percentual": row.percentage,
            }
            for number, row in enumerate(data.movements, 1)
        ],
    }


def render_block(table: str, rows: list[dict]) -> str:
    target = sql.Identifier("vrac_bolsas", table).as_string()
    key = sql.Identifier(KEYS[table]).as_string()
    payload = _literal(json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
    return f"""
BEGIN;
CREATE TEMP TABLE bolsa_linhas ON COMMIT DROP AS
 SELECT * FROM jsonb_populate_recordset(NULL::{target}, {payload}::jsonb);
INSERT INTO {target} SELECT x.* FROM pg_temp.bolsa_linhas x
 WHERE EXISTS (SELECT 1 FROM vrac_bolsas.cargas c WHERE c.id=x.carga AND NOT c.publicada)
 ON CONFLICT DO NOTHING;
DO $$ BEGIN
 IF EXISTS (SELECT * FROM pg_temp.bolsa_linhas
  EXCEPT ALL SELECT a.* FROM {target} a JOIN pg_temp.bolsa_linhas b USING(carga,{key})) THEN
  RAISE EXCEPTION 'Bloco de bolsas não conferido';
 END IF;
END $$;
COMMIT;
"""


def _checkpoint(data: ScholarshipExtract) -> dict:
    batch = _literal(str(_batch(data)))
    result = remote_query(
        sql=f"""
 SELECT periodo, fingerprint, publicada,
  (SELECT count(*) FROM vrac_bolsas.matriculas WHERE carga = c.id) AS matriculas,
  (SELECT count(*) FROM vrac_bolsas.populacao WHERE carga = c.id) AS populacao,
  (SELECT count(*) FROM vrac_bolsas.movimentos WHERE carga = c.id) AS movimentos,
  (SELECT count(DISTINCT aluno) FROM vrac_bolsas.movimentos WHERE carga = c.id) AS bolsistas
 FROM vrac_bolsas.cargas c WHERE id = {batch};
"""
    )
    expected = {
        "periodo": data.period,
        "fingerprint": data.fingerprint,
        "matriculas": len(data.membership),
        "populacao": len(data.enrollment_rows),
        "movimentos": len(data.movements),
        "bolsistas": len({row.student for row in data.movements}),
    }
    if len(result) != 1 or any(result[0].get(key) != value for key, value in expected.items()):
        raise RuntimeError("O manifesto ou as contagens do lote divergem do arquivo.")
    return {
        "batch": str(_batch(data)),
        "publicada": result[0]["publicada"],
        **{key: value for key, value in expected.items() if key != "fingerprint"},
    }


def stage(data: ScholarshipExtract) -> dict:
    directory = create_private_run_directory(
        Path(tempfile.gettempdir()) / "vrac-scholarships-load", str(uuid4()), workspace=ROOT
    )
    path = directory / "load.sql"
    try:
        batch, digest = _literal(str(_batch(data))), _literal(data.fingerprint)
        path.write_text(
            f"""
 INSERT INTO vrac_bolsas.cargas (id, periodo, fingerprint)
 VALUES ({batch}, {data.period}, {digest}) ON CONFLICT (id) DO NOTHING;
""",
            encoding="utf-8",
        )
        remote_query(path=path, read_only=False)
        for table, rows in projection(data).items():
            for offset in range(0, len(rows), BLOCK):
                path.write_text(
                    render_block(table, rows[offset : offset + BLOCK]), encoding="utf-8"
                )
                remote_query(path=path, read_only=False)
            print(json.dumps({"conferidos": table, "linhas": len(rows)}), flush=True)
        return _checkpoint(data)
    finally:
        path.unlink(missing_ok=True)
        directory.rmdir()


def publish(data: ScholarshipExtract) -> dict:
    metadata = _checkpoint(data)
    if metadata["publicada"]:
        return metadata
    batch = _literal(str(_batch(data)))
    remote_query(
        sql=f"""
BEGIN;
LOCK TABLE vrac_bolsas.cargas IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
 UPDATE vrac_bolsas.cargas SET publicada = true WHERE id = {batch}
  AND (SELECT count(*) FROM vrac_bolsas.matriculas WHERE carga = {batch}) = {len(data.membership)}
  AND (SELECT count(*) FROM vrac_bolsas.populacao WHERE carga = {batch})
      = {len(data.enrollment_rows)}
  AND (SELECT count(*) FROM vrac_bolsas.movimentos WHERE carga = {batch}) = {len(data.movements)};
 IF NOT FOUND THEN RAISE EXCEPTION 'Lote de bolsas incompleto'; END IF;
END $$;
COMMIT;
""",
        read_only=False,
    )
    metadata = _checkpoint(data)
    if not metadata["publicada"]:
        raise RuntimeError("A publicação do lote não foi confirmada.")
    return metadata


def apply_schema(migration: Path = MIGRATION) -> None:
    version, name = migration.stem.split("_", 1)
    version_sql = _literal(version)
    body = migration.read_text(encoding="utf-8")
    observed = remote_query(
        sql=f"""
 SELECT statements = ARRAY[{_literal(body)}] AS same
 FROM supabase_migrations.schema_migrations WHERE version = {version_sql};
"""
    )
    if observed:
        if observed != [{"same": True}]:
            raise RuntimeError("Migração registrada com conteúdo diferente.")
        return
    remote_query(
        sql=f"""
BEGIN;
{body}
INSERT INTO supabase_migrations.schema_migrations(version, name, statements)
 VALUES ({version_sql}, {_literal(name)}, ARRAY[{_literal(body)}]);
COMMIT;
""",
        read_only=False,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("schema", "stage", "verify", "publish"))
    parser.add_argument("--file", type=Path)
    parser.add_argument("--project-ref", choices=(PROJECT_REF,), required=True)
    parser.add_argument("--authorized-destination", action="store_true", required=True)
    args = parser.parse_args()
    try:
        if args.phase == "schema":
            apply_schema()
            print("Migração de bolsas registrada no projeto autorizado.")
        else:
            if args.file is None:
                parser.error("Informe --file para operar sobre um lote.")
            data = read_extract(args.file)
            action = {"stage": stage, "verify": _checkpoint, "publish": publish}[args.phase]
            print(json.dumps(action(data)), flush=True)
    except (OSError, ValueError, RuntimeError):
        print("Etapa não confirmada. Nenhum detalhe do provedor ou registro foi exibido.")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
