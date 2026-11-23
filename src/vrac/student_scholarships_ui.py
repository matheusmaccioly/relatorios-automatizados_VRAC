"""Análise agregada de bolsas na mesma interface das análises de alunos."""

import os
from datetime import UTC, datetime
from pathlib import Path

import streamlit as st

from vrac.analyses.academic import dimension_label, period_label
from vrac.analyses.student_scholarships import (
    ACADEMIC_FILTERS,
    MOVEMENT_FILTERS,
    Dimension,
    ScholarshipData,
    ScholarshipDataError,
    calculate_scholarships,
    facets,
    month_label,
    read_scholarships,
)
from vrac.branding import Branding
from vrac.db.institutional_scholarships import RemoteScholarships, load_remote_scholarships
from vrac.db.institutional_students import load_options
from vrac.demo_data import DemoDataError
from vrac.department_hierarchy import ALL_CENTERS, ALL_DEPARTMENTS, institutional_hierarchy
from vrac.navigation import SCHOLARSHIPS_PREFIX
from vrac.provenance import INSTITUTIONAL_SOURCE, LOCAL_SCHOLARSHIPS_SOURCE, nature
from vrac.settings import DataMode, DemoSource, Environment, Settings
from vrac.student_general_ui import render_results
from vrac.ui_kit import ARTIFACT_CACHE, filter_review, info_button, step

PREFIX = SCHOLARSHIPS_PREFIX + "_"
FILTERS = ACADEMIC_FILTERS | MOVEMENT_FILTERS
CHART_LEVELS = ("Curso/Programa", "Curso e habilitação")


def configured_csv(settings: Settings) -> Path | None:
    """O operador habilita o extrato na VM, com o servidor vinculado ao loopback."""
    if (
        settings.environment != Environment.DEVELOPMENT
        or settings.data_mode != DataMode.PSEUDONYMIZED
        or settings.demo_source != DemoSource.SUPABASE
        or st.get_option("server.address") not in {"127.0.0.1", "::1"}
    ):
        return None
    path = os.environ.get("VRAC_BOLSAS_CSV")
    return Path(path) if path else None


def _discard() -> None:
    for key in ("result", "generated"):
        st.session_state.pop(PREFIX + key, None)
    cache = st.session_state.get(ARTIFACT_CACHE, {})
    for key in tuple(cache):
        if key[0].startswith(SCHOLARSHIPS_PREFIX + "-"):
            del cache[key]


def clear() -> None:
    _discard()
    for key in tuple(st.session_state):
        if key.startswith(PREFIX):
            del st.session_state[key]


def _reset() -> None:
    _discard()
    for key in (*FILTERS, "months", "detail"):
        st.session_state.pop(PREFIX + key, None)


def _format_months(data: ScholarshipData | RemoteScholarships, months: tuple[int, ...]) -> str:
    return ", ".join(month_label(data.period, month) for month in months) or "Nenhum"


def _filters(
    labels: dict[str, str], available: dict[str, tuple[Dimension, ...]], *, box: str
) -> dict[str, tuple[Dimension, ...]]:
    selected = {}
    with st.expander(box, expanded=True):
        columns = st.columns(3)
        for index, (field, title) in enumerate(labels.items()):
            values = available[field]
            default = None
            if field == "nivel":
                if "Graduação" not in values:
                    values = (*values, "Graduação")
                default = [values.index("Graduação")]
            elif field == "curso" and any(v in (None, "", "DOMÍNIO ADICIONAL") for v in values):
                default = [
                    i for i, v in enumerate(values) if v not in (None, "", "DOMÍNIO ADICIONAL")
                ]
            with columns[index % 3]:
                indices = st.multiselect(
                    title,
                    range(len(values)),
                    default=default,
                    format_func=lambda option, items=values: dimension_label(items[option]),
                    key=PREFIX + field,
                    placeholder="Todos",
                )
                if indices or default == []:
                    selected[field] = tuple(values[i] for i in indices)
    return selected


def render(path: Path | None, branding: Branding, *, active: bool) -> None:
    if not active:
        return
    try:
        _render(path, branding)
    except (DemoDataError, ScholarshipDataError) as error:
        clear()
        st.error(str(error))


def _render(path: Path | None, branding: Branding) -> None:
    autorun = st.session_state.pop(PREFIX + "autorun", False)
    requested = st.session_state.pop(PREFIX + "department", ALL_DEPARTMENTS)
    if path is None:
        data = remote = load_remote_scholarships()
        scope = remote
        source = INSTITUTIONAL_SOURCE
    else:
        access = load_options()
        data = read_scholarships(path, access.departments)
        remote = None
        scope = (access, data.departments, data.fingerprint)
        source = LOCAL_SCHOLARSHIPS_SOURCE
    if st.session_state.get(PREFIX + "scope") != scope:
        clear()
        st.session_state[PREFIX + "scope"] = scope
    hierarchy = institutional_hierarchy(data.departments)
    center_key = PREFIX + "center"
    centers = (ALL_CENTERS, *hierarchy.centers)
    if autorun and requested not in (ALL_DEPARTMENTS, *data.departments):
        _discard()
        st.warning("O departamento solicitado não está disponível no seu recorte de bolsas.")
        return
    if autorun:
        st.session_state[center_key] = ALL_CENTERS
        st.session_state[PREFIX + "center_scope"] = ALL_CENTERS
        st.session_state[PREFIX + "departments"] = (
            list(data.departments) if requested == ALL_DEPARTMENTS else [requested]
        )
    if st.session_state.get(center_key, ALL_CENTERS) not in centers:
        st.session_state[center_key] = ALL_CENTERS

    with st.container(key="vrac-panel-alunos-bolsas-filters"):
        step(1, "Defina o recorte")
        first, second = st.columns(2)
        with first:
            center = st.selectbox(
                "Centro", centers, key=center_key, help="Restringe a lista de departamentos."
            )
        departments_available = hierarchy.departments_for(center)
        if st.session_state.get(PREFIX + "center_scope") != center:
            _discard()
            st.session_state.pop(PREFIX + "departments", None)
            st.session_state[PREFIX + "center_scope"] = center
        with second:
            departments = tuple(
                st.multiselect(
                    "Departamentos",
                    departments_available,
                    default=departments_available,
                    key=PREFIX + "departments",
                )
            )
        with st.container(horizontal=True, vertical_alignment="center"):
            st.caption(f"{hierarchy.note} Lote de dados {data.fingerprint[:8]}.")
            info_button(
                (
                    nature(source),
                    "Os departamentos disponíveis seguem o seu acesso.",
                ),
                key=PREFIX + "fonte",
                title="Sobre estes dados",
            )
        if not departments:
            _discard()
            st.info("Selecione ao menos um departamento.")
            return

        if st.session_state.get(PREFIX + "filter_scope") != departments:
            _reset()
            st.session_state[PREFIX + "filter_scope"] = departments
        step(2, "Refine os filtros, se precisar, e calcule")
        st.caption(
            "Seleções vazias incluem todos os valores disponíveis. Ao mudar um filtro, "
            "calcule novamente para atualizar resultados e arquivos."
        )
        first, second = st.columns(2)
        with first:
            st.selectbox("Semestre", (data.period,), format_func=period_label, disabled=True)
        with second:
            months = tuple(
                st.multiselect(
                    "Mês de movimento",
                    data.months,
                    format_func=lambda month: month_label(data.period, month),
                    key=PREFIX + "months",
                    placeholder="Todos os meses disponíveis",
                )
            )
        if data.missing_months:
            st.caption(f"Sem cobertura no extrato: {_format_months(data, data.missing_months)}.")
        available = remote.facets(departments) if remote is not None else facets(data, departments)
        filters = _filters(ACADEMIC_FILTERS, available, box="Filtros acadêmicos")
        filters.update(_filters(MOVEMENT_FILTERS, available, box="Filtros de bolsas"))
        with st.container(horizontal=True, horizontal_alignment="right"):
            info_button(
                (
                    "A seleção inicial segue o painel: Graduação e cursos com nome, "
                    "exceto DOMÍNIO ADICIONAL.",
                    "Mês, setor e tipo de bolsa afetam os movimentos e as matrículas com bolsa. "
                    "A população total segue o recorte acadêmico.",
                ),
                key=PREFIX + "filtros",
                title="Como estes filtros funcionam",
            )
        detail = st.selectbox(
            "Detalhe das barras por forma de ingresso", CHART_LEVELS, key=PREFIX + "detail"
        )
        context = {
            "Centro": center,
            "Departamentos": ", ".join(departments),
            "Semestre": period_label(data.period),
            "Meses de movimento": _format_months(data, months or data.months),
            "Meses sem cobertura no extrato": _format_months(data, data.missing_months),
            **{
                title: "Todos"
                if field not in filters
                else (
                    ", ".join(map(dimension_label, filters[field])) or "Nenhum no recorte inicial"
                )
                for field, title in FILTERS.items()
            },
            "Detalhe das barras por forma de ingresso": detail,
        }
        signature = (center, departments, months, filters, detail)
        if st.session_state.get(PREFIX + "signature") != signature:
            _discard()
            st.session_state[PREFIX + "signature"] = signature
        with st.container(horizontal=True, vertical_alignment="center"):
            run = st.button("Calcular resultados", type="primary", key=PREFIX + "run")
            st.button(
                "Limpar filtros",
                key=PREFIX + "reset",
                type="tertiary",
                on_click=_reset,
                help="Restaura os filtros iniciais do painel e mantém os departamentos escolhidos.",
            )
        with st.expander("Conferir filtros selecionados", expanded=False):
            filter_review(context)

    if run or autorun:
        _discard()
        with st.spinner("Calculando a análise..."):
            expanded = detail == CHART_LEVELS[1]
            st.session_state[PREFIX + "result"] = (
                remote.calculate(departments, months, filters, expanded=expanded)
                if remote is not None
                else calculate_scholarships(data, departments, months, filters, expanded=expanded)
            )
        st.session_state[PREFIX + "generated"] = datetime.now(UTC)
    result = st.session_state.get(PREFIX + "result")
    if result is None:
        with st.container(key="vrac-empty-alunos-bolsas"):
            st.info(
                "Recorte pronto. Clique em Calcular resultados para ver os gráficos "
                "e liberar os arquivos deste recorte."
            )
        return
    render_results(
        result,
        context,
        branding,
        st.session_state[PREFIX + "generated"],
        panel="vrac-panel-alunos-bolsas-results",
        prefix=SCHOLARSHIPS_PREFIX,
        recorte=f"{context['Departamentos']} · {context['Semestre']}",
        run=run or autorun,
    )
