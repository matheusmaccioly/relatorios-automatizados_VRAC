"""Arquivo local, cálculos agregados e navegação de bolsas com dados fictícios."""

import csv
import io
import time
from datetime import UTC, datetime
from pathlib import Path
from types import SimpleNamespace
from zipfile import ZipFile

import pytest
from streamlit.testing.v1 import AppTest

from vrac.analyses.academic_export import report_zip
from vrac.analyses.student_scholarships import (
    COLUMNS,
    ScholarshipDataError,
    calculate_scholarships,
    facets,
    read_scholarships,
)
from vrac.branding import load_branding
from vrac.charts import academic_chart, render_png
from vrac.demo_data import DemoOptions
from vrac.department_hierarchy import institutional_hierarchy
from vrac.navigation import SCHOLARSHIPS, STUDENTS_PICKER, VIEW_KEY
from vrac.provenance import INSTITUTIONAL_SOURCE
from vrac.settings import DataMode, DemoSource, Environment, Settings
from vrac.student_scholarships_ui import PREFIX, configured_csv
from vrac.supabase_auth import SupabaseSession

ROOT = Path(__file__).resolve().parents[1]
BATCH = "30000000-0000-4000-8000-000000000099"
STUDENTS = tuple(f"00000000-0000-4000-8000-{index:012d}" for index in range(1, 6))


def pop(student: str, department: str = "ADM", *, level: str = "1", name: str = "Curso A"):
    code = {"Curso A": "A", "Outro departamento": "B", "DOMÍNIO ADICIONAL": "C"}.get(name, "PG")
    academic = (
        department,
        "Centro teste",
        level,
        code,
        name,
        "H",
        "Habilitação teste",
        "D",
        level,
        code,
        name,
        "H",
        "Habilitação teste",
        "Vestibular teste",
        "20261",
        "MT",
        "Matriculado",
    )
    return ("POPULACAO", student, "20262", *academic, *(["NULL"] * 6))


def move(student: str, month: int = 7, percent: int | str = 0, kind: str = "Tipo A"):
    return (
        "MOVIMENTO",
        student,
        "20262",
        *(["NULL"] * 17),
        "2026",
        month,
        "Setor teste",
        "Grupo teste",
        kind,
        percent,
    )


@pytest.fixture
def scholarship_csv(tmp_path):
    path = tmp_path / "bolsas.csv"
    a, b, c, d, e = STUDENTS
    rows = (
        pop(a),
        pop(a),
        pop(b),
        pop(c, "IND", name="Outro departamento"),
        pop(d, level="2", name="PROGRAMA DE POS-GRADUACAO EM TESTE"),
        pop(e, name="DOMÍNIO ADICIONAL"),
        move(a),
        move(a),
        move(a, 7, "NULL"),
        move(a, 8, 100, "Tipo B"),
        move(c, 9, 50, "Tipo restrito"),
        move(d, 8, 40),
        move(e, 8, 100),
    )
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        csv.writer(stream, delimiter=";").writerows(rows)
    return path


def test_records_recipients_denominator_and_authorized_facets(scholarship_csv):
    data = read_scholarships(scholarship_csv, ("ADM",))
    terms = facets(data, ("ADM",))
    assert data.departments == ("ADM",)
    assert data.months == (7, 8) and data.missing_months == (9, 10, 11, 12)
    assert "Tipo restrito" not in terms["tipo"] and "Outro departamento" not in terms["curso"]
    assert terms["subnivel"] == ("Acadêmico", "Bacharelado")
    assert "PPG EM TESTE" in terms["curso"]

    academic = {"nivel": ("Graduação",), "curso": ("Curso A",)}
    result = calculate_scholarships(data, ("ADM",), (), academic)
    assert tuple(m.value for m in result.metrics) == (4, 1, 2, 50.0)
    tables = {table.key: table for table in result.tables}
    assert tables["faixas"].rows == (("100%", 1), ("0%", 2), ("Não informado (nulo)", 1))
    assert tables["grupos"].rows == (("Grupo teste", "Tipo A", 3), ("Grupo teste", "Tipo B", 1))
    assert tables["ingresso"].rows == (("Curso A", 4),)

    august = calculate_scholarships(
        data, ("ADM",), (8,), academic | {"tipo": ("Tipo B",)}, expanded=True
    )
    assert tuple(m.value for m in august.metrics) == (1, 1, 2, 50.0)
    assert august.tables[2].rows == (("Curso A · Habilitação teste", 1),)
    zero = calculate_scholarships(data, ("ADM",), (8,), academic | {"setor": ("Outro setor",)})
    assert tuple(m.value for m in zero.metrics) == (0, 0, 2, 0.0)
    absent = calculate_scholarships(data, ("ADM",), (), academic | {"curso": ("Curso ausente",)})
    assert tuple(m.value for m in absent.metrics) == (None, None, 0, None)
    with pytest.raises(ScholarshipDataError):
        calculate_scholarships(data, ("IND",), (), {})
    with pytest.raises(ScholarshipDataError):
        calculate_scholarships(data, ("ADM",), (12,), {})


def test_header_and_ambiguous_or_orphan_ids(scholarship_csv):
    with scholarship_csv.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.reader(stream, delimiter=";"))

    def write(extra=()):
        with scholarship_csv.open("w", encoding="utf-8-sig", newline="") as stream:
            csv.writer(stream, delimiter=";").writerows((COLUMNS, *rows, *extra))

    write()
    assert read_scholarships(scholarship_csv, ("ADM",)).months == (7, 8)
    write((pop(STUDENTS[0], "IND"),))
    with pytest.raises(ScholarshipDataError, match="formato incompatível"):
        read_scholarships(scholarship_csv, ("ADM",))
    write((move("00000000-0000-4000-8000-000000000100"),))
    with pytest.raises(ScholarshipDataError, match="formato incompatível"):
        read_scholarships(scholarship_csv, ("ADM",))


def test_exports_are_institutional_and_exclusively_aggregate(scholarship_csv):
    data = read_scholarships(scholarship_csv, ("ADM",))
    result = calculate_scholarships(data, ("ADM",), (), {"nivel": ("Graduação",)})
    branding = load_branding()
    images = {
        f"analise-corrente-bolsas/{spec.table}.png": render_png(
            lambda spec=spec: academic_chart(result, spec, branding)
        )
        for spec in result.charts
    }
    bundle = report_zip((result,), datetime(2026, 11, 23, tzinfo=UTC), images=images)
    with ZipFile(io.BytesIO(bundle)) as archive:
        assert len([name for name in archive.namelist() if name.endswith(".png")]) == 3
        assert {
            name.rsplit("/", 1)[-1] for name in archive.namelist() if name.endswith(".csv")
        } == {
            "summary.csv",
            "proporcao.csv",
            "faixas.csv",
            "ingresso.csv",
            "grupos.csv",
        }
        for name in archive.namelist():
            payload = archive.read(name)
            assert b"aluno_id" not in payload and all(
                student.encode() not in payload for student in STUDENTS
            )
        assert b'"synthetic": false' in archive.read("manifesto.json")
        assert b"Extrato local de bolsas" in archive.read("manifesto.json")


def test_configured_file_only_in_authenticated_loopback_development(monkeypatch, scholarship_csv):
    monkeypatch.setenv("VRAC_BOLSAS_CSV", str(scholarship_csv))
    monkeypatch.setattr("vrac.student_scholarships_ui.st.get_option", lambda name: "127.0.0.1")
    assert configured_csv(Settings()) is None
    institutional = Settings(Environment.DEVELOPMENT, DataMode.PSEUDONYMIZED, DemoSource.SUPABASE)
    assert configured_csv(institutional) == scholarship_csv
    assert (
        configured_csv(
            Settings(Environment.PRODUCTION, DataMode.PSEUDONYMIZED, DemoSource.SUPABASE)
        )
        is None
    )
    monkeypatch.setattr("vrac.student_scholarships_ui.st.get_option", lambda name: "0.0.0.0")
    assert configured_csv(institutional) is None


@pytest.mark.parametrize("remote", [False, True], ids=["csv-local", "supabase"])
def test_navigation_filters_and_revoked_student_scope(monkeypatch, scholarship_csv, remote):
    sample = read_scholarships(scholarship_csv, ("ADM", "IND"))

    class Client:
        departments = ["ADM", "IND"]
        calls = []

        def rpc(self, name, params=None):
            self.calls.append(name)
            if remote:
                assert name == "vrac_bolsas_correntes"
                operation = params["p_operacao"]
                if operation == "opcoes":
                    data = dict(
                        batch=BATCH,
                        period=20262,
                        fingerprint=sample.fingerprint,
                        departments=self.departments,
                        months=[7, 8, 9],
                    )
                else:
                    assert params["p_carga"] == BATCH
                    assert params["p_departamentos"] == ["ADM"]
                    data = {"batch": BATCH}
                    if operation == "filtros":
                        data["filters"] = {
                            key: list(values) for key, values in facets(sample, ("ADM",)).items()
                        }
                    else:
                        assert operation == "calcular"
                        assert params["p_filtros"]["curso"] == ("Curso A", "PPG EM TESTE")
                        assert params["p_filtros"]["nivel"] == ("Graduação",)
                        only_july = params["p_meses"] == [7]
                        moves = 3 if only_july else 4
                        data.update(
                            population=2,
                            recipients=1,
                            movements=moves,
                            bands=[[0, 2], [None, 1], *([] if only_july else [[100, 1]])],
                            groups=[
                                ["Grupo teste", "Tipo A", 3],
                                *([] if only_july else [["Grupo teste", "Tipo B", 1]]),
                            ],
                            entries=[["A", "Curso A", None, None, "Vestibular teste", moves]],
                        )
                return SimpleNamespace(execute=lambda: SimpleNamespace(data=data))
            assert params == {}
            assert name == "vrac_alunos_options"
            data = {
                "batch": BATCH,
                "departments": self.departments,
                "start": 20261,
                "end": 20262,
                "origin": "institucional_pseudonimizada",
                "synthetic": False,
            }
            return SimpleNamespace(execute=lambda: SimpleNamespace(data=data))

    client = Client()
    session = SupabaseSession(
        client,
        "fixture-usuario",
        "fixture-token",
        "fixture-refresh",
        time.time() + 3600,
        departments=("ADM", "IND"),
        verified_until=time.time() + 900,
        data_mode=DataMode.PSEUDONYMIZED,
        batch=BATCH,
    )
    monkeypatch.setenv("VRAC_BOLSAS_CSV", str(scholarship_csv))
    monkeypatch.setenv("VRAC_ENVIRONMENT", "production" if remote else "development")
    monkeypatch.setenv("VRAC_DEMO_SOURCE", "supabase")
    monkeypatch.setattr("vrac.auth_ui.require_login", lambda mode: session)
    monkeypatch.setattr(
        "vrac.ui.load_demo_options",
        lambda settings: DemoOptions(
            ("ADM", "IND"),
            ("2026.1", "2026.2"),
            "2026.2",
            INSTITUTIONAL_SOURCE,
        ),
    )
    monkeypatch.setattr(
        "vrac.ui.load_department_hierarchy",
        lambda settings: institutional_hierarchy(("ADM", "IND")),
    )
    monkeypatch.setattr("vrac.ui._faculty_area", lambda *args, **kwargs: None)

    app = AppTest.from_file(str(ROOT / "app.py"), default_timeout=45).run()
    assert not app.exception and client.calls == []
    app.selectbox(key="home_analysis").select(SCHOLARSHIPS.code).run()
    app.selectbox(key="home_department").select("ADM").run()
    app.button(key="home_start").click().run()
    assert not app.exception and app.session_state[VIEW_KEY] == "Alunos"
    assert app.session_state[STUDENTS_PICKER] == SCHOLARSHIPS.code
    assert tuple(m.value for m in app.session_state[PREFIX + "result"].metrics) == (4, 1, 2, 50.0)
    assert len(app.get("vega_lite_chart")) == 3
    assert any(expander.label == "Filtros usados neste resultado" for expander in app.expander)
    assert any(expander.label == "Bolsas por grupo e tipo" for expander in app.expander)
    assert all("aluno_id" not in table.value.columns for table in app.dataframe)
    assert any(button.label == "Baixar dados (ZIP)" for button in app.button)

    app.multiselect(key=PREFIX + "months").select(7).run()
    assert not app.exception and PREFIX + "result" not in app.session_state
    assert not app.get("vega_lite_chart")
    app.button(key=PREFIX + "run").click().run()
    assert tuple(m.value for m in app.session_state[PREFIX + "result"].metrics) == (3, 1, 2, 50.0)
    client.departments = []
    app.run()
    assert not app.exception and app.error and PREFIX + "result" not in app.session_state
    assert not app.get("vega_lite_chart")
    assert not any(button.label == "Baixar dados (ZIP)" for button in app.button)
