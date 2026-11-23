"""Séries semestrais, separação de recortes e dois gráficos de Pagantes x Bolsistas."""

import csv

import matplotlib.pyplot as plt
import pytest
from matplotlib.colors import to_hex
from streamlit.testing.v1 import AppTest

from vrac.analyses.student_payments import (
    COURSE_FIELDS,
    FIELDS,
    PaymentsError,
    calculate_payments,
    read_payments,
)
from vrac.branding import load_branding
from vrac.charts import academic_chart
from vrac.db.institutional_students import StudentOptions
from vrac.web_charts import interactive_chart


@pytest.fixture
def extract(tmp_path):
    path = tmp_path / "agregados.tsv"
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, delimiter="\t")
        writer.writerow(f"[{name}]" for name in FIELDS)
        writer.writerows(
            (
                ("ADM", "2025.1", 10, 2, 0, 7, 4, 1, None, 2),
                ("ADM", "2026.1", 0, 0, None, 0, 1, 0, 1, None),
                ("ECO", "2025.1", 10, 2, 1, 7, 4, 1, 1, 2),
                ("CCS", "2025.1", 19, 3, 1, 13, 7, 2, 1, 3),
                ("CCS", "2026.1", 18, 3, 1, 12, 6, 1, 1, 3),
            )
        )
    return path


def test_two_series_keep_source_totals_missing_and_zero(extract):
    data = read_payments(extract)
    result = calculate_payments(data, ("ADM",), ("ADM",), 20251, 20261)
    enrolled, entrants = result.tables
    assert enrolled.rows[0] == ("2025.1", 10, 2, 0, 7, 20.0, 0.0, 70.0)
    assert entrants.rows[0] == ("2025.1", 4, 1, None, 2, 25.0, None, 50.0)
    assert enrolled.rows[1] == ("2025.2", *([None] * 7))
    assert enrolled.rows[2] == ("2026.1", 0, 0, None, 0, None, None, None)
    assert all(spec.kind == "stacked_column" and len(spec.series) == 3 for spec in result.charts)
    center = calculate_payments(data, ("ADM", "ECO"), ("ADM", "ECO"), 20251, 20251)
    assert center.tables[0].rows[0][1] == 19
    with pytest.raises(PaymentsError):
        calculate_payments(data, ("ADM",), ("ADM", "ECO"), 20251, 20251)


def test_rejects_duplicate_semester(extract):
    with extract.open("a", encoding="utf-8", newline="") as stream:
        csv.writer(stream, delimiter="\t").writerow(("ADM", "2025.1", *([1] * 8)))
    with pytest.raises(PaymentsError):
        read_payments(extract)


def test_stacks_match_power_bi_and_keep_reference_total_in_the_tooltip(extract):
    data = read_payments(extract)
    result = calculate_payments(data, ("ADM",), ("ADM",), 20251, 20261)
    branding = load_branding()
    for spec, totals in zip(result.charts, ((7, 2, 0), (2, 1, None)), strict=True):
        spec_web = interactive_chart(result, spec, branding).to_dict()
        bars = spec_web["layer"][0]
        assert bars["mark"]["type"] == "bar"
        assert bars["encoding"]["y"]["stack"] == "zero"
        assert bars["encoding"]["order"]["sort"] == "ascending"
        assert bars["encoding"]["x"]["sort"] == ["2025.1", "2025.2", "2026.1"]
        assert spec.series == ("Pagantes integrais", "Bolsistas integrais", "Bolsistas parciais")
        assert spec.total_column not in spec.series
        assert spec.total_column in [
            item["title"]
            for item in spec_web["layer"][-1]["encoding"]["tooltip"]
            if "title" in item
        ]
        colors = bars["encoding"]["color"]["scale"]["range"]
        assert colors == [branding.tokens["colors"][key] for key in spec.color_tokens]
        assert len(set(colors)) == 3
        figure = academic_chart(result, spec, branding)
        try:
            patches = [
                series[0]
                for series in figure.axes[0].containers
                if series.get_label() in spec.series
            ]
            assert [to_hex(patch.get_facecolor()).upper() for patch in patches] == colors
            assert [patch.get_y() for patch in patches] == [0, totals[0], sum(totals[:2])]
            assert [
                patch.get_height() for patch in patches if patch.get_height() == patch.get_height()
            ] == [value for value in totals if value is not None]
        finally:
            plt.close(figure)


@pytest.fixture
def extract_by_course(tmp_path):
    path = tmp_path / "por_curso.tsv"
    administration = (10, 2, 0, 7, 4, 1, None, 2)
    other = (0, 0, None, 0, 1, 0, 1, None)
    economics = (10, 2, 1, 7, 4, 1, 1, 2)
    engineering = (3, 1, None, 2, 1, None, None, 1)
    with path.open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, delimiter="\t")
        writer.writerow(COURSE_FIELDS)
        writer.writerows(
            (
                ("ADM", "2025.1", "", *administration),
                ("ADM", "2026.1", "", *other),
                ("ECO", "2025.1", "", *economics),
                ("CCS", "2025.1", "", 20, 4, 1, 14, 8, 2, 1, 4),
                ("CCS", "2026.1", "", *other),
                ("IND", "2025.1", "", *engineering),
                ("ADM", "2025.1", "Administração", *administration),
                ("ADM", "2026.1", "Outro curso", *other),
                ("ECO", "2025.1", "Economia", *economics),
                ("IND", "2025.1", "Engenharia", *engineering),
            )
        )
    return path


def test_multiple_courses_and_departments_keep_blank_and_zero(extract_by_course):
    data = read_payments(extract_by_course)
    result = calculate_payments(
        data,
        ("ADM", "ECO", "IND"),
        ("ADM", "IND"),
        20251,
        20261,
        courses=("Administração", "Engenharia"),
    )
    assert result.tables[0].rows[0][:5] == ("2025.1", 13, 3, 0, 9)
    assert result.tables[1].rows[0][:5] == ("2025.1", 5, 1, None, 3)
    assert result.tables[0].rows[-1][1] is None
    with pytest.raises(PaymentsError, match="cursos disponíveis"):
        calculate_payments(data, ("ADM",), ("ADM",), 20251, 20251, courses=("Engenharia",))


def test_course_extract_must_reconcile_to_direct_counts(extract_by_course):
    data = extract_by_course.read_text(encoding="utf-8")
    extract_by_course.write_text(
        data.replace("CCS\t2025.1\t\t20", "CCS\t2025.1\t\t19"), encoding="utf-8"
    )
    with pytest.raises(PaymentsError, match="totais por curso"):
        read_payments(extract_by_course)


def test_ui_filters_departments_and_courses_and_clears_cached_results(
    monkeypatch, extract_by_course
):
    scope = ["ADM", "ECO", "IND"]
    monkeypatch.setattr(
        "vrac.student_payments_ui.load_options",
        lambda: StudentOptions("fixture", tuple(scope), 20251, 20261),
    )
    app = AppTest.from_string(
        f"""
from pathlib import Path
from vrac.branding import load_branding
from vrac.student_payments_ui import render
render(Path({str(extract_by_course)!r}), load_branding(), active=True)
"""
    ).run()
    app.selectbox(key="student_payments_center").select("CCS").run()
    assert app.multiselect(key="student_payments_departments").value == ["ADM", "ECO"]
    assert app.multiselect(key="student_payments_curso").options == [
        "Administração",
        "Economia",
        "Outro curso",
    ]
    app.multiselect(key="student_payments_curso").set_value(["Administração", "Economia"]).run()
    app.button(key="student_payments_run").click().run()
    assert not app.exception
    assert len(app.get("vega_lite_chart")) == 2
    assert len(app.get("download_button")) == 5
    assert app.session_state["student_payments_result"][0].tables[0].rows[0][1] == 20
    app.multiselect(key="student_payments_curso").set_value(["Economia"]).run()
    assert not app.get("download_button")
    app.button(key="student_payments_run").click().run()
    assert app.session_state["student_payments_result"][0].tables[0].rows[0][1] == 10
    app.selectbox(key="student_payments_start").select(20252).run()
    assert not app.get("vega_lite_chart")
    app.multiselect(key="student_payments_departments").set_value(["ADM"]).run()
    assert app.selectbox(key="student_payments_start").value == 20252
    assert app.multiselect(key="student_payments_curso").options == ["Administração", "Outro curso"]
    assert app.multiselect(key="student_payments_curso").value == []
    app.multiselect(key="student_payments_departments").set_value(["ECO"]).run()
    assert app.selectbox(key="student_payments_start").value == 20251
    assert app.selectbox(key="student_payments_end").value == 20251
    scope[:] = ["ADM"]
    app.run()
    assert not app.exception and not app.get("vega_lite_chart")
    assert app.multiselect(key="student_payments_departments").options == ["ADM"]
