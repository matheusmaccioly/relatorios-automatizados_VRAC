"""Publica e confere o extrato de Pagantes x Bolsistas no projeto da PoC."""

import argparse
import json
import tempfile
from pathlib import Path
from uuid import uuid4

from psycopg import sql

from vrac.analyses.student_payments import FIELDS, PaymentsExtract, read_payments
from vrac.db.private_io import create_private_run_directory
from vrac.dev.scholarships_remote import apply_schema
from vrac.dev.supabase_migration import PROJECT_REF, ROOT, remote_query

MIGRATION = ROOT / "supabase/migrations/20261124134426_vrac_pagantes_bolsistas.sql"


def render_load(data: PaymentsExtract) -> str:
    rows = [
        {
            "carga": data.fingerprint,
            "departamento": department,
            "curso": course,
            "semestre": semester,
            **dict(zip(FIELDS[2:], counts, strict=True)),
        }
        for (department, course), periods in data.course_rows.items()
        for semester, counts in periods.items()
    ]
    if not 1 <= len(rows) <= 4096:
        raise ValueError("A carga requer um extrato de contagens por curso.")
    template = (ROOT / "sql/payments_remote_import.sql").read_text(encoding="utf-8")
    payload = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    return sql.SQL(template).format(payload=sql.Literal(payload)).as_string()


def verify(data: PaymentsExtract) -> dict:
    semesters = {semester for periods in data.course_rows.values() for semester in periods}
    if not semesters:
        raise ValueError("Extrato por curso ausente.")
    expected = {
        "publicada": True,
        "linhas": sum(map(len, data.course_rows.values())),
        "departamentos": len({department for department, _ in data.course_rows}),
        "semestres": len(semesters),
        "inicio": min(semesters),
        "fim": max(semesters),
    }
    template = (ROOT / "sql/payments_remote_verify.sql").read_text(encoding="utf-8")
    query = sql.SQL(template).format(fingerprint=sql.Literal(data.fingerprint)).as_string()
    if remote_query(sql=query) != [expected]:
        raise RuntimeError("A publicação ou a cobertura do lote não foi confirmada.")
    return expected


def publish(data: PaymentsExtract) -> dict:
    body = render_load(data)
    directory = create_private_run_directory(
        Path(tempfile.gettempdir()) / "vrac-payments-load", str(uuid4()), workspace=ROOT
    )
    path = directory / "load.sql"
    try:
        path.write_text(body, encoding="utf-8")
        remote_query(path=path, read_only=False)
        return verify(data)
    finally:
        path.unlink(missing_ok=True)
        directory.rmdir()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("schema", "publish", "verify"))
    parser.add_argument("--file", type=Path)
    parser.add_argument("--project-ref", choices=(PROJECT_REF,), required=True)
    parser.add_argument("--authorized-destination", action="store_true", required=True)
    args = parser.parse_args()
    try:
        if args.phase == "schema":
            apply_schema(MIGRATION)
            print("Migração de Pagantes x Bolsistas registrada no projeto autorizado.")
        else:
            if args.file is None:
                parser.error("Informe --file para selecionar o extrato agregado.")
            extract = read_payments(args.file)
            result = publish(extract) if args.phase == "publish" else verify(extract)
            print(json.dumps(result), flush=True)
    except (OSError, ValueError, RuntimeError):
        print("Etapa não confirmada. Nenhum detalhe do provedor ou registro foi exibido.")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
