"""Pagantes x Bolsistas, com resultados agregados e recortes autorizados."""

from datetime import UTC, datetime
from pathlib import Path

import streamlit as st

from vrac.analyses.academic import period_label
from vrac.analyses.student_payments import (
    LEVEL_SCOPE,
    PaymentsError,
    calculate_payments,
    read_payments,
)
from vrac.branding import Branding
from vrac.db.institutional_payments import read_published_payments
from vrac.db.institutional_students import FILTERS, load_options, periods
from vrac.demo_data import DemoDataError
from vrac.department_hierarchy import ALL_CENTERS, ALL_DEPARTMENTS, institutional_hierarchy
from vrac.navigation import PAYMENTS_PREFIX
from vrac.organisation_ui import student_organisation_filters
from vrac.student_general_ui import render_results
from vrac.ui_kit import ARTIFACT_CACHE, filter_review, info_button, step

PREFIX = PAYMENTS_PREFIX + "_"


def _discard() -> None:
    st.session_state.pop(PREFIX + "result", None)
    cache = st.session_state.get(ARTIFACT_CACHE, {})
    for key in tuple(cache):
        if key[0].startswith(PAYMENTS_PREFIX + "-"):
            del cache[key]


def clear() -> None:
    _discard()
    for key in tuple(st.session_state):
        if key.startswith(PREFIX):
            del st.session_state[key]


def _reset() -> None:
    _discard()
    for field in ("start", "end", "curso"):
        st.session_state.pop(PREFIX + field, None)


def render(path: Path | None, branding: Branding, *, active: bool) -> None:
    if not active:
        return
    try:
        _render(path, branding)
    except (DemoDataError, PaymentsError) as error:
        clear()
        st.error(str(error))


def _render(path: Path | None, branding: Branding) -> None:
    autorun = st.session_state.pop(PREFIX + "autorun", False)
    requested = st.session_state.pop(PREFIX + "department", ALL_DEPARTMENTS)
    access = load_options()
    extract = (
        read_payments(path) if path is not None else read_published_payments(access.departments)
    )
    allowed = extract.departments_for(access.departments)
    if not allowed:
        raise PaymentsError(
            "Nenhum recorte de Pagantes x Bolsistas está disponível para seu acesso."
        )
    source = (access, extract.source, extract.fingerprint)
    if st.session_state.get(PREFIX + "source") != source:
        clear()
        st.session_state[PREFIX + "source"] = source
    if autorun:
        if requested not in (ALL_DEPARTMENTS, *allowed):
            _discard()
            st.warning("O departamento solicitado não está disponível no seu recorte.")
            return
        st.session_state[PREFIX + "center"] = ALL_CENTERS
        st.session_state[PREFIX + "center_scope"] = ALL_CENTERS
        st.session_state[PREFIX + "departments"] = (
            list(allowed) if requested == ALL_DEPARTMENTS else [requested]
        )
        _reset()

    hierarchy = institutional_hierarchy(allowed)
    with st.container(key="vrac-panel-alunos-pagantes-filters"):
        step(1, "Defina o recorte")
        center, departments = student_organisation_filters(hierarchy, prefix=PAYMENTS_PREFIX)
        with st.container(horizontal=True, vertical_alignment="center"):
            st.caption(hierarchy.note)
            info_button(
                (
                    "Os departamentos disponíveis seguem o seu acesso.",
                    "O extrato segue a seleção acadêmica do painel e exclui Mestrado, "
                    "Doutorado, curso em branco e DOMÍNIO ADICIONAL.",
                ),
                key=PREFIX + "source_info",
                title="Sobre estes dados",
            )
        if not departments:
            _discard()
            st.info("Selecione ao menos um departamento.")
            return
        try:
            rows = extract.counts_for(departments)
        except PaymentsError as error:
            _discard()
            st.info(str(error))
            return
        if not rows:
            _discard()
            st.info("Nenhum semestre disponível nos departamentos escolhidos.")
            return
        axis = periods(min(rows), max(rows))
        for field in ("start", "end"):
            key = PREFIX + field
            if key in st.session_state and st.session_state[key] not in axis:
                del st.session_state[key]
        step(2, "Refine os filtros, se precisar, e calcule")
        st.caption(
            "Seleções vazias incluem todos os cursos disponíveis. "
            "Ao mudar um filtro, calcule novamente para atualizar resultados e arquivos."
        )
        left, right = st.columns(2)
        with left:
            start = st.selectbox(
                "Semestre inicial", axis, key=PREFIX + "start", format_func=period_label
            )
        with right:
            end = st.selectbox(
                "Semestre final",
                axis,
                index=len(axis) - 1,
                key=PREFIX + "end",
                format_func=period_label,
            )
        if st.session_state.get(PREFIX + "course_scope") != departments:
            st.session_state.pop(PREFIX + "curso", None)
            st.session_state[PREFIX + "course_scope"] = departments
        available_courses = extract.courses_for(departments)
        with st.expander("Filtros acadêmicos", expanded=True):
            courses = tuple(
                st.multiselect(
                    FILTERS["curso"],
                    available_courses,
                    key=PREFIX + "curso",
                    placeholder="Todos" if available_courses else "Use o extrato por curso",
                    disabled=not available_courses,
                )
            )
        context = {
            "Centro": center,
            "Departamentos": ", ".join(departments),
            "Semestre inicial": period_label(start),
            "Semestre final": period_label(end),
            "Nível": LEVEL_SCOPE,
            FILTERS["curso"]: ", ".join(courses) or "Todos no extrato",
        }
        signature = (center, departments, start, end, courses)
        if st.session_state.get(PREFIX + "signature") != signature:
            _discard()
            st.session_state[PREFIX + "signature"] = signature
        if start > end:
            st.warning("O semestre inicial deve ser anterior ou igual ao final.")
            return
        with st.container(horizontal=True, vertical_alignment="center"):
            run = st.button("Calcular resultados", type="primary", key=PREFIX + "run")
            st.button(
                "Limpar filtros",
                type="tertiary",
                key=PREFIX + "reset",
                on_click=_reset,
                help="Restaura o intervalo completo e todos os cursos do recorte.",
            )
        with st.expander("Conferir filtros selecionados", expanded=False):
            filter_review(context)

    if run or autorun:
        with st.spinner("Calculando a análise..."):
            result = calculate_payments(
                extract, access.departments, departments, start, end, courses=courses
            )
        st.session_state[PREFIX + "result"] = (result, datetime.now(UTC))
    saved = st.session_state.get(PREFIX + "result")
    if saved is None:
        with st.container(key="vrac-empty-alunos-pagantes"):
            st.info(
                "Recorte pronto. Clique em Calcular resultados para ver os gráficos "
                "e liberar os arquivos."
            )
        return
    result, generated = saved
    render_results(
        result,
        context,
        branding,
        generated,
        panel="vrac-panel-alunos-pagantes-results",
        prefix=PAYMENTS_PREFIX,
        recorte=f"{context['Departamentos']} · {period_label(start)} a {period_label(end)}",
        run=run or autorun,
    )
