"""A lista docente mantém os valores da R01 ao reproduzir as duas referências."""

from dataclasses import replace

from vrac.analyses.faculty_overview import OverviewFilters, compute_overview
from vrac.analyses.faculty_overview_fixture import load_fixture
from vrac.faculty_presentation import _detail_frames


def test_faculty_lists_sort_names_without_losing_duplicate_rows_or_source_states() -> None:
    overview = compute_overview(load_fixture("SINT-A"), OverviewFilters())
    first, second, *others = overview.detail
    detail = (
        replace(first, name="Zélia fictícia"),
        replace(second, name="Ana fictícia"),
        replace(second, name="Ana fictícia"),
        *others,
    )
    general, workload = _detail_frames(replace(overview, detail=detail))
    assert len(general) == len(workload) == len(detail)
    assert list(general.columns) == [
        "Departamento",
        "Matrícula funcional",
        "Nome de exibição",
        "Quadro de Professores",
        "Categoria Funcional",
    ]
    assert general["Nome de exibição"].tolist()[:2] == ["Ana fictícia", "Ana fictícia"]
    assert general.iloc[-1]["Nome de exibição"] == "Zélia fictícia"
    assert workload.iloc[0]["Horas Reais (Semestre Atual)"] == "0"
    assert workload.iloc[0]["CH Contratada"] == "20"
    assert workload.iloc[0]["Indicador de CH"] == "Sem alocação (CH = 0)"
    assert list(workload.columns)[:9] == [
        "Semestre",
        "Departamento",
        "Matrícula funcional",
        "Nome de exibição",
        "Quadro de Professores",
        "Categoria Funcional",
        "Indicador de CH",
        "Horas Reais (Semestre Atual)",
        "CH Contratada",
    ]
    states = workload.set_index("Matrícula funcional")
    assert states.loc["880000004", "Horas Reais (Semestre Atual)"] == "ausente"
    assert states.loc["880000004", "Estado das Horas Reais"] == "Nulo na fonte"
    assert "880000005" not in states.index  # quadro vazio: fora do filtro de página


def test_empty_faculty_lists_retain_the_column_contract() -> None:
    overview = compute_overview(load_fixture("SINT-VAZIO"), OverviewFilters())
    general, workload = _detail_frames(overview)
    assert general.empty and workload.empty
    assert "Matrícula funcional" in general
    assert "Estado das Horas Reais" in workload
