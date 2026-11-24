"""Tela fechada dos roteiros acadêmicos calculados na demonstração local."""

from collections.abc import Callable
from dataclasses import asdict, replace
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

import pandas as pd
import streamlit as st

from vrac.analyses.academic import (
    ANALYSIS_NAMES,
    DEFAULT_GROUP_A,
    DEFAULT_GROUP_B,
    DEFAULT_STATUS,
    OVERVIEW_FOLDER,
    PAYMENTS_KIND,
    QP_CADRE,
    SCHOLARSHIPS_KIND,
    TITLES,
    AnalysisFilters,
    AnalysisKind,
    CalculatedAnalysis,
    ChartSpec,
    ResultTable,
    blocked,
    calculate,
    chart_unit,
    export_folder,
    function_periods,
)
from vrac.analyses.academic_data import AcademicSource
from vrac.analyses.academic_export import report_zip, result_context, summary_table, table_csv
from vrac.analyses.academic_quality import inspect_source
from vrac.analyses.export import _write, detail_csv, summary_csv
from vrac.analyses.faculty_overview import (
    NOT_INFORMED,
    FacultyOverview,
    OverviewFilters,
    compute_overview,
    filter_options,
    is_faculty_cadre,
)
from vrac.analyses.pdf_export import report_pdf
from vrac.analyses.student_payments import TITLE as PAYMENTS_TITLE
from vrac.analyses.student_payments import PaymentsError, calculate_payments, read_payments
from vrac.analyses.verification import (
    IDENTITY,
    RULE_ID,
    Context,
    Status,
    VerificationSession,
)
from vrac.analyses.workload_detail import DISCIPLINE_COLUMNS, NO_DISCIPLINES, workload_details
from vrac.branding import Branding
from vrac.charts import academic_chart, render_png
from vrac.demo_data import (
    DemoDataError,
    DemoOptions,
    load_academic_source,
    load_department_hierarchy,
)
from vrac.faculty_presentation import (
    composition_pngs,
    render_composition,
    render_faculty_details,
    render_faculty_metric,
)
from vrac.feedback import OVERVIEW_STATUS
from vrac.feedback_ui import render_feedback
from vrac.indicators import change_label
from vrac.navigation import COMPLETE_CODES
from vrac.organisation_ui import OrganisationScope, organisation_filters
from vrac.provenance import (
    LOCAL_PAYMENTS_SOURCE,
    SUPABASE_PAYMENTS_SOURCE,
    is_institutional,
    nature,
)
from vrac.settings import DemoSource, Settings
from vrac.ui_kit import (
    card_header,
    data_table,
    download_button,
    filter_review,
    info_button,
    scroll_to,
    show_chart,
    step,
    used_filters,
)
from vrac.web_charts import interactive_chart

ANALYSIS_GUIDE = {
    "R01": (
        "Como está composto o corpo docente?",
        "Cadastro atual por departamento, quadro e categoria funcional, com as Horas Reais "
        "de cada professor. O intervalo de semestres não altera o cadastro atual.",
    ),
    "R02": (
        "Como um grupo de quadros se compara a outro?",
        "Escolha os quadros e categorias de cada grupo, como no filtro Quadro/Categoria "
        "Funcional do painel. Padrão: QP (PROF PRINCIPAL) e Geral (todos os quadros).",
    ),
    "R03": (
        "Como o quadro de professores evoluiu no período?",
        "Professores ativos por quadro, semestre e mês. O total do semestre conta pessoas "
        "distintas e não é a soma dos meses.",
    ),
    "R04": (
        "Qual a carga horária de cada professor no semestre?",
        "Horas Reais (Semestre Atual), CH Contratada e Indicador de CH por quadro, em ordem "
        "decrescente de Horas Reais, com o detalhamento das turmas oferecidas.",
    ),
    "R05": (
        "Quais professores recebem gratificação por função?",
        "Gratificações por função, departamento e mês, com uma série por quadro e a dupla "
        "função do cadastro. Gratificação não comprova contratação.",
    ),
    "R06": (
        "Como evoluíram os alunos matriculados, bolsistas, formados e ingressantes?",
        "As quatro séries da Análise Geral do painel, por curso, habilitação, turno, nível "
        "e forma de ingresso. Matrículas distintas não são alunos únicos.",
    ),
}

# Filtros que cada análise realmente usa; ao calcular várias, aparecem os de todas.
# Os ocultos mantêm o valor inicial do formulário, sem alterar o cálculo daquela análise.
INTERVAL_ANALYSES = {"R03", "R05", "R06"}
WORKLOAD_ANALYSES = {"R04"}
CADRE_ANALYSES = {"R01", "R03", "R04", "R05"}
CATEGORY_ANALYSES = {"R01", "R03", "R04", "R05"}
STATUS_ANALYSES = {"R01", "R02", "R04", "R05"}
GROUP_ANALYSES = {"R02"}
ACADEMIC_ANALYSES = {"R06"}

# Sufixos das chaves; cada aba usa o seu prefixo para não misturar estados.
FILTER_WIDGET_KEYS = (
    "first",
    "last",
    "workload_period",
    "cadres",
    "categories",
    "statuses",
    "group_a_name",
    "group_a_cadres",
    "group_a_categories",
    "group_b_name",
    "group_b_cadres",
    "group_b_categories",
    "courses",
    "qualifications",
    "shifts",
    "levels",
    "entries",
)

# Pilhas em que uma pessoa pode constar em mais de uma série (histórico por quadro).
OVERLAPPING_STACKS = {"history", "monthly_history"}
# Códigos e datas são inteiros na tabela, mas não são quantidades.
NOT_QUANTITIES = {"Vínculo pseudonimizado", "Matrícula fictícia", "Ano", "Mês"}
CHANGE_COLUMN = "Variação %"


def analysis_names() -> dict[str, str]:
    """Nomes do seletor associados aos códigos, na ordem apresentada."""
    return {
        "Análise Geral dos professores": "R01",
        **{value: key for key, value in TITLES.items()},
    }


def _clear(*, source: bool = False, prefix: str = "suite") -> None:
    for key in (
        "results",
        "result_key",
        "generated",
        "overview",
        "verification",
        "execution_id",
    ):
        st.session_state.pop(f"{prefix}_{key}", None)
    if source:
        st.session_state.pop(f"{prefix}_source", None)
        st.session_state.pop(f"{prefix}_loaded_at", None)


def _format(value: object) -> str:
    if value is None or value is pd.NA or (isinstance(value, float) and pd.isna(value)):
        return "ausente"
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return str(value) if isinstance(value, int) else f"{value:g}".replace(".", ",")
    return str(value)


def _percent(value: object) -> str:
    """Uma casa decimal só na tela; o CSV mantém a precisão calculada."""
    if value is None or pd.isna(value):
        return "ausente"
    return f"{value:.1f}".replace(".", ",")


def _display(table) -> None:
    if not table.rows:
        st.info("Sem registros para esta tabela no recorte selecionado.")
        return
    raw = pd.DataFrame(table.rows, columns=table.columns)
    numeric = [
        name
        for name in table.columns
        if name not in NOT_QUANTITIES
        and any(isinstance(value, int | float) for value in raw[name])
        and all(value is None or isinstance(value, int | float) for value in raw[name])
    ]
    shown = raw.map(_format)
    for name in table.columns:
        if "%" in name and name in numeric:
            shown[name] = raw[name].map(_percent)
    if CHANGE_COLUMN in raw:
        shown[CHANGE_COLUMN] = [
            change_label(None if pd.isna(value) else value, text)
            for value, text in zip(raw[CHANGE_COLUMN], shown[CHANGE_COLUMN], strict=True)
        ]
    data_table(shown, numeric=numeric)
    st.caption(f"Unidade: {table.unit}. {table.note}")


def _pick(label: str, options: set[str], key: str) -> tuple[str, ...]:
    # Remover seleções que deixaram de existir quando a origem é recarregada.
    if key in st.session_state:
        st.session_state[key] = [x for x in st.session_state[key] if x in options]
    return tuple(
        st.multiselect(label, sorted(options), key=key, placeholder="Todos", persist_state="page")
    )


def _reset_filters(prefix: str) -> None:
    """Limpa somente o recorte analítico, preservando a origem explicitamente carregada."""
    _clear(prefix=prefix)
    for key in FILTER_WIDGET_KEYS:
        st.session_state.pop(f"{prefix}_{key}", None)


def _filters(source: AcademicSource, kinds: frozenset[str], prefix: str) -> AnalysisFilters:
    periods = source.periods
    first_period, last_period, workload_period = periods[0], periods[-1], periods[-1]
    st.caption(
        "Seleções vazias incluem todos os valores disponíveis. "
        "Ao mudar um filtro, calcule novamente para atualizar resultados e arquivos."
    )
    single = len(kinds) == 1
    show_interval = bool(kinds & INTERVAL_ANALYSES)
    show_workload = bool(kinds & WORKLOAD_ANALYSES)
    # Gratificações alcançam todas as competências da fonte, como a página do painel sem
    # ano selecionado; as demais análises seguem nos semestres de Horas Reais e histórico.
    wide = function_periods(source) if "R05" in kinds else periods
    interval = wide if kinds & INTERVAL_ANALYSES == {"R05"} else periods
    if show_interval or show_workload:
        fields = iter(st.columns(3 if show_interval and show_workload else 2))
    if show_interval:
        for name in ("first", "last"):  # seleção de outra lista de semestres não vale aqui
            if st.session_state.get(f"{prefix}_{name}", interval[0]) not in interval:
                st.session_state.pop(f"{prefix}_{name}")
        with next(fields):
            first_period = st.selectbox(
                "Semestre inicial",
                interval,
                key=f"{prefix}_first",
                persist_state="page",
                help="Início do intervalo usado no histórico docente, funções e matrículas.",
            )
        with next(fields):
            last_period = st.selectbox(
                "Semestre final",
                interval,
                index=len(interval) - 1,
                key=f"{prefix}_last",
                persist_state="page",
                help="Fim do intervalo, incluindo o semestre selecionado.",
            )
    functions_first = ""
    if interval is periods and wide[0] != periods[0] and first_period == periods[0]:
        functions_first = wide[0]
        st.caption(
            f"Gratificações: com o intervalo a partir de {periods[0]}, entram também as "
            f"competências anteriores da fonte, desde {wide[0]}, como no painel."
        )
    if show_workload:
        with next(fields):
            workload_period = st.selectbox(
                "Semestre da carga horária",
                periods,
                index=len(periods) - 1,
                key=f"{prefix}_workload_period",
                persist_state="page",
                help="Semestre da carga horária; não é a soma do intervalo de semestres.",
            )
    cadres = {
        r.cadre or NOT_INFORMED
        for r in (*source.faculty.register, *source.history, *source.workloads)
    }
    categories = {r.category or NOT_INFORMED for r in (*source.faculty.register, *source.history)}
    staff_cadres: tuple[str, ...] = ()
    staff_categories: tuple[str, ...] = ()
    statuses: tuple[str, ...] = ()
    groups: dict[str, object] = {}
    if kinds & (CATEGORY_ANALYSES | STATUS_ANALYSES | GROUP_ANALYSES):
        with st.expander("Filtros docentes", expanded=single):
            first, second, third = st.columns(3)
            if kinds & CADRE_ANALYSES:
                with first:
                    staff_cadres = _pick("Quadro", cadres, f"{prefix}_cadres")
            if kinds & CATEGORY_ANALYSES:
                with second:
                    staff_categories = _pick(
                        "Categoria Funcional", categories, f"{prefix}_categories"
                    )
            if kinds & STATUS_ANALYSES:
                with third:
                    statuses = _statuses(source, f"{prefix}_statuses")
            if kinds & GROUP_ANALYSES:
                groups = _group_filters(source, prefix)
            with st.container(horizontal=True, horizontal_alignment="right"):
                info_button(
                    (
                        "Situação começa em ATIVO, como no painel; vale para a Análise Geral, "
                        "a comparação, a carga horária e as gratificações.",
                        "No histórico, o filtro de quadro escolhe as séries exibidas e "
                        "preserva o total; na carga e nas gratificações recorta a população.",
                        "Na comparação, cada grupo tem os próprios quadros e categorias; "
                        "seleção vazia inclui todos.",
                    ),
                    key=f"{prefix}-filtros-docentes",
                    title="Como estes filtros funcionam",
                )
    courses: tuple[str, ...] = ()
    qualifications: tuple[str, ...] = ()
    levels: tuple[str, ...] = ()
    shifts: tuple[str, ...] = ()
    entries: tuple[str, ...] = ()
    if kinds & ACADEMIC_ANALYSES:
        with st.expander("Filtros acadêmicos", expanded=single):
            student_rows = (*source.students, *source.student_history)
            courses = _pick(
                "Cursos (códigos separados)", {r.course for r in student_rows}, f"{prefix}_courses"
            )
            first, second = st.columns(2)
            with first:
                qualifications = _pick(
                    "Habilitações",
                    {r.qualification for r in student_rows if r.qualification},
                    f"{prefix}_qualifications",
                )
                levels = _pick(
                    "Níveis", {r.level for r in student_rows if r.level}, f"{prefix}_levels"
                )
            with second:
                shifts = _pick(
                    "Turnos", {r.shift for r in student_rows if r.shift}, f"{prefix}_shifts"
                )
                entries = _pick(
                    "Formas de ingresso",
                    {r.entry_kind for r in student_rows if r.entry_kind},
                    f"{prefix}_entries",
                )
            with st.container(horizontal=True, horizontal_alignment="right"):
                info_button(
                    (
                        "As situações de cada série seguem a regra documentada.",
                        "Cursos não são unidos pelo nome.",
                    ),
                    key=f"{prefix}-filtros-academicos",
                    title="Como estes filtros funcionam",
                )
    return AnalysisFilters(
        first_period,
        last_period,
        workload_period,
        courses=courses,
        cadres=staff_cadres,
        categories=staff_categories,
        qualifications=qualifications,
        shifts=shifts,
        levels=levels,
        entry_kinds=entries,
        statuses=statuses,
        functions_first_period=functions_first,
        **groups,
    )


def _statuses(source: AcademicSource, key: str) -> tuple[str, ...]:
    """Situação do cadastro; começa em ATIVO, como o segmentador do painel."""
    options = sorted({r.status or NOT_INFORMED for r in source.faculty.register})
    if key not in st.session_state:
        st.session_state[key] = [x for x in options if x == DEFAULT_STATUS]
    return _pick("Situação", set(options), key)


def _group_filters(source: AcademicSource, prefix: str) -> dict[str, object]:
    """Grupo A × Grupo B: cada um com nome, quadros e categorias (hierarquia do painel)."""
    rows = [r for r in source.faculty.register if is_faculty_cadre(r.cadre)]
    cadres = sorted({r.cadre for r in rows if r.cadre})
    st.caption(
        "Compare dois grupos de professores. Cada grupo é uma seleção de Quadro e "
        "Categoria Funcional; seleção vazia inclui todos."
    )
    chosen: dict[str, object] = {}
    for column, letter, name, default in zip(
        st.columns(2, gap="medium"),
        ("a", "b"),
        (DEFAULT_GROUP_A, DEFAULT_GROUP_B),
        ([QP_CADRE] if QP_CADRE in cadres else [], []),
        strict=True,
    ):
        with column, st.container(border=True):
            base = f"{prefix}_group_{letter}"
            if f"{base}_name" not in st.session_state:
                st.session_state[f"{base}_name"] = name
            if f"{base}_cadres" not in st.session_state:
                st.session_state[f"{base}_cadres"] = default
            label = st.text_input(
                f"Nome do grupo {letter.upper()}", key=f"{base}_name", max_chars=40
            )
            selected = _pick("Quadro", set(cadres), f"{base}_cadres")
            categories = {
                r.category or NOT_INFORMED for r in rows if not selected or r.cadre in selected
            }
            chosen |= {
                f"group_{letter}_name": label.strip(),
                f"group_{letter}_cadres": selected,
                f"group_{letter}_categories": _pick(
                    "Categoria Funcional", categories, f"{base}_categories"
                ),
            }
    return chosen


def filter_descriptions(
    scope: OrganisationScope, source: AcademicSource, filters: AnalysisFilters
) -> dict[str, str]:
    """Recorte por extenso, igual na tela, no ZIP e no PDF."""
    return {
        "Centro": scope.center,
        "Departamento": scope.department,
        "Departamentos efetivos": ", ".join(scope.departments),
        "Origem": source.faculty.source,
        "Referência inicial": filters.first_period,
        "Referência final": filters.last_period,
        "Semestre da carga": filters.workload_period,
        **(
            {"Gratificações desde": filters.functions_first_period}
            if filters.functions_first_period
            else {}
        ),
        "Situação": ", ".join(filters.statuses) or "Todas",
        "Quadro": ", ".join(filters.cadres) or "Todos",
        "Categoria Funcional": ", ".join(filters.categories) or "Todas",
        f"Grupo A ({filters.group_a_name})": _group_text(
            filters.group_a_cadres, filters.group_a_categories
        ),
        f"Grupo B ({filters.group_b_name})": _group_text(
            filters.group_b_cadres, filters.group_b_categories
        ),
        "Cursos": ", ".join(filters.courses) or "Todos",
        "Habilitações": ", ".join(filters.qualifications) or "Todas",
        "Turnos": ", ".join(filters.shifts) or "Todos",
        "Níveis": ", ".join(filters.levels) or "Todos",
        "Formas de ingresso": ", ".join(filters.entry_kinds) or "Todas",
    }


def _group_text(cadres: tuple[str, ...], categories: tuple[str, ...]) -> str:
    return (", ".join(cadres) or "Todos os quadros") + (
        f" › {', '.join(categories)}" if categories else ""
    )


def default_filters(source: AcademicSource) -> AnalysisFilters:
    """Recorte inicial do formulário: o mesmo padrão do painel (ATIVO; QP × Geral)."""
    periods = source.periods
    cadres = {r.cadre for r in source.faculty.register if r.cadre}
    statuses = {r.status for r in source.faculty.register if r.status}
    wide = function_periods(source)
    return AnalysisFilters(
        periods[0],
        periods[-1],
        periods[-1],
        group_a_cadres=(QP_CADRE,) if QP_CADRE in cadres else (),
        statuses=(DEFAULT_STATUS,) if DEFAULT_STATUS in statuses else (),
        functions_first_period=wide[0] if wide[0] != periods[0] else "",
    )


def _table_download(
    result: CalculatedAnalysis,
    table: ResultTable,
    generated_at: datetime,
    export_context: dict[str, str] | None,
    *,
    key: str,
) -> None:
    download_button(
        "Baixar tabela (CSV)",
        table_csv(result, table, generated_at, export_context),
        file_name=f"vrac-{export_folder(result.kind)}-{table.key}.csv",
        mime="text/csv",
        key=key,
    )


def _chart_context(
    result: CalculatedAnalysis, specification: ChartSpec, export_context: dict[str, str] | None
) -> dict[str, str]:
    table = next(t for t in result.tables if t.key == specification.table)
    return result_context(result, export_context) | {
        "Análise": result.title,
        "Gráfico": specification.title,
        "Unidade": chart_unit(result, specification),
        "Avisos": " | ".join((*result.notes, table.note)),
    }


def _chart_png(
    result: CalculatedAnalysis,
    specification: ChartSpec,
    branding: Branding,
    chart_context: dict[str, str],
) -> Callable[[], bytes]:
    return lambda: render_png(
        lambda: academic_chart(result, specification, branding), chart_context
    )


def _visible_charts(result: CalculatedAnalysis) -> list[tuple[int, ChartSpec]]:
    """Gráficos com ao menos um valor; série toda ausente não vira gráfico vazio."""
    visible = []
    for index, specification in enumerate(result.charts):
        table = next(t for t in result.tables if t.key == specification.table)
        series = specification.series
        if specification.total_column is not None:
            series = (*series, specification.total_column)
        if table.rows and any(
            row[table.columns.index(s)] is not None for row in table.rows for s in series
        ):
            visible.append((index, specification))
    return visible


def _full_width(result: CalculatedAnalysis, specification: ChartSpec) -> bool:
    if (
        specification.kind == "stacked_column"
        or specification.table in {"monthly_history", "real_hours_by_cadre"}
        or (result.kind == SCHOLARSHIPS_KIND and specification.table == "ingresso")
    ):
        return True
    table = next(t for t in result.tables if t.key == specification.table)
    return specification.kind == "line" and len(specification.series) > 1 and len(table.rows) > 12


def _chart_card(
    result: CalculatedAnalysis,
    specification: ChartSpec,
    index: int,
    branding: Branding,
    generated_at: datetime,
    *,
    prefix: str,
    export_context: dict[str, str] | None,
    csv_key: str,
) -> tuple[str, Callable[[], bytes]]:
    """Gráfico primeiro e tabela sob demanda, com a unidade e o gerador do PNG do pacote."""
    table = next(t for t in result.tables if t.key == specification.table)
    unit = chart_unit(result, specification)
    chart_context = _chart_context(result, specification, export_context)
    png = _chart_png(result, specification, branding, chart_context)

    with st.container(border=True):
        with card_header(
            specification.title, f"Unidade: {unit}", key=f"{prefix}-{result.kind}-{index}"
        ):
            if result.kind == SCHOLARSHIPS_KIND:
                info_button(
                    (table.note,) if table.note else (),
                    key=f"{prefix}-{result.kind}-{index}",
                    title="Como ler este gráfico",
                )
            elif specification.table == "real_hours_by_cadre":
                info_button(
                    (
                        "Cada barra mostra o total de professores com aquele valor de Horas "
                        "Reais. Os segmentos mostram os quadros.",
                    ),
                    key=f"{prefix}-{result.kind}-{index}",
                    title="Como ler este gráfico",
                )
            elif specification.kind == "stacked_bar":
                info_button(
                    (
                        "As barras empilham presenças por quadro, com possível sobreposição.",
                        "A altura da pilha não é o total de pessoas distintas; consulte o "
                        "gráfico do total e a tabela da mesma competência ou semestre.",
                    )
                    if specification.table in OVERLAPPING_STACKS
                    else (
                        "Cada professor entra em um único quadro; a barra inteira é o total "
                        "de professores da categoria.",
                        "Um professor com mais de uma função aparece em cada uma delas; as "
                        "barras não devem ser somadas.",
                    ),
                    key=f"{prefix}-{result.kind}-{index}",
                    title="Como ler este gráfico",
                )
            download_button(
                "Baixar gráfico (PNG)",
                png,
                file_name=f"vrac-{export_folder(result.kind)}-grafico-{index + 1}.png",
                mime="image/png",
                key=f"{prefix}_{result.kind}_png_{index}",
                type="tertiary",
                on_click="ignore",
            )
        show_chart(
            f"{prefix}-{result.kind}-{index}",
            chart_context,
            lambda: interactive_chart(result, specification, branding),
            key=f"{prefix}_{result.kind}_chart_{index}",
        )
        with st.expander("Ver tabela do gráfico"):
            _display(table)
            _table_download(result, table, generated_at, export_context, key=csv_key)
    return f"{export_folder(result.kind)}/grafico-{index + 1}.png", png


def _workload_disciplines(result: CalculatedAnalysis, workload: ResultTable, *, key: str) -> None:
    allocations = next((table for table in result.tables if table.key == "allocation_detail"), None)
    details = workload_details(workload, allocations)
    if not details:
        return
    index = st.selectbox(
        "Professor para detalhar",
        range(len(details)),
        index=None,
        format_func=lambda i: f"{details[i].name} · {details[i].department}",
        key=key,
    )
    if index is None:
        return
    teacher = details[index]
    with st.container(border=True):
        st.markdown("**Disciplinas lecionadas**")
        if teacher.disciplines:
            _display(
                ResultTable(
                    "disciplines",
                    "Disciplinas lecionadas",
                    DISCIPLINE_COLUMNS,
                    teacher.disciplines,
                    "alocações por turma",
                )
            )
        else:
            st.info(NO_DISCIPLINES)


def _render_result(
    result: CalculatedAnalysis,
    branding: Branding,
    generated_at: datetime,
    *,
    prefix: str = "suite",
    export_context: dict[str, str] | None = None,
) -> dict[str, Callable[[], bytes]]:
    urgent = result.status in {"Bloqueado", "Parcial"}
    with st.container(horizontal=True, vertical_alignment="center"):
        st.subheader(result.title)
        info_button(result.notes, key=f"{prefix}-{result.kind}")
    st.caption(
        f"Situação: {result.status}"
        + (" — os motivos estão no ícone ⓘ" if urgent and result.notes else "")
    )
    with st.container(key=f"vrac-narrative-{prefix}-{result.kind}"):
        st.write(result.narrative)
    if result.metrics:
        with st.container(key=f"vrac-metrics-{prefix}-{result.kind}"):
            columns = st.columns(min(len(result.metrics), 5))
            for index, metric in enumerate(result.metrics):
                with columns[index % len(columns)]:
                    st.metric(
                        metric.label,
                        "—"
                        if metric.value is None
                        else _percent(metric.value)
                        if metric.unit == "%"
                        else _format(metric.value),
                        help=f"{metric.unit}. {metric.status}. {metric.note}",
                    )
    images = {}
    visible = _visible_charts(result)
    # Séries mensais e curvas com várias séries precisam da largura toda; as demais
    # ficam duas por linha.
    wide = [item for item in visible if _full_width(result, item[1])]
    narrow = [item for item in visible if item not in wide]
    charted: set[str] = set()

    def card(index: int, specification: ChartSpec) -> None:
        # Uma tabela pode alimentar dois gráficos; a primeira chave segue a da tabela.
        csv_key = f"{prefix}_{result.kind}_{specification.table}_csv"
        name, build = _chart_card(
            result,
            specification,
            index,
            branding,
            generated_at,
            prefix=prefix,
            export_context=export_context,
            csv_key=f"{csv_key}_{index}" if specification.table in charted else csv_key,
        )
        charted.add(specification.table)
        images[name] = build

    for index, specification in wide:
        card(index, specification)
    for start in range(0, len(narrow), 2):
        pair = narrow[start : start + 2]
        targets = st.columns(2, gap="medium") if len(pair) == 2 else [st.container()]
        for target, (index, specification) in zip(targets, pair, strict=True):
            with target:
                card(index, specification)
    if visible:
        st.caption(
            "Passe o cursor sobre o gráfico para ler os valores. Nos gráficos com várias séries, "
            "clique na legenda para destacar (Shift permite várias) e clique duas vezes para "
            "limpar. O destaque não altera filtros, totais, tabelas ou downloads. Para os "
            "números completos, abra Ver tabela do gráfico."
        )
    summary = summary_table(result)
    tables = [
        table
        for table in (*((summary,) if summary.rows else ()), *result.tables)
        if table.key not in charted
    ]
    if tables:
        title = "Outras tabelas e arquivos" if visible else "Tabelas e arquivos"
        st.html(f'<div class="vrac-subtitle">{title}</div>')
    for table in tables:
        # Sem gráfico, a tabela é o próprio resultado e não fica escondida.
        with st.expander(table.title, expanded=not visible):
            _display(table)
            if table.key == "workload":
                _workload_disciplines(
                    result, table, key=f"{prefix}_workload_teacher_{generated_at.isoformat()}"
                )
            _table_download(
                result,
                table,
                generated_at,
                export_context,
                key=f"{prefix}_{result.kind}_{table.key}_csv",
            )
    return images


R01_UNAVAILABLE = (
    {f"{OVERVIEW_FOLDER}/indisponivel.txt": b"Cadastro docente indisponivel; sem resultado."},
    {"kind": "R01", "status": "indisponível"},
)
R01_REFERENCE = (
    "Referência: cadastro atual; categoria e departamento contam linhas com matrícula; "
    "total e quadro contam matrículas funcionais distintas.",
    "Horas Reais: maior semestre por professor. Atualização da fonte: não disponível.",
)


def _overview_of(source: AcademicSource, filters: AnalysisFilters) -> tuple[FacultyOverview, bool]:
    """R01 no recorte; devolve também se alguma seleção não existe no cadastro atual."""
    requested = OverviewFilters(
        frozenset(filters.cadres) if filters.cadres else None,
        frozenset(filters.categories) if filters.categories else None,
        frozenset(filters.statuses) if filters.statuses else None,
    )
    # O formulário compartilhado inclui domínios históricos: valores sem cadastro
    # atual correspondem a nenhuma linha da R01, sem bloquear outros roteiros.
    options = filter_options(source.faculty)
    effective = OverviewFilters(
        requested.cadres & set(options.cadres) if requested.cadres is not None else None,
        requested.categories & set(options.categories)
        if requested.categories is not None
        else None,
        requested.statuses & set(options.statuses) if requested.statuses is not None else None,
    )
    result = replace(compute_overview(source.faculty, effective), filters=requested)
    return result, requested != effective


def _overview_files(
    result: FacultyOverview, generated_at: datetime, export_context: dict[str, str]
) -> tuple[dict[str, str], dict[str, bytes | Callable[[], bytes]], dict[str, str]]:
    export_context = export_context | {
        "Snapshot": result.fingerprint,
        "Versão dos dados": result.version,
    }
    files = {
        f"{OVERVIEW_FOLDER}/resumo.csv": summary_csv(result, generated_at, export_context),
        f"{OVERVIEW_FOLDER}/lista-conferencia.csv": detail_csv(
            result, generated_at, export_context
        ),
    }
    manifest = {
        "kind": "R01",
        "status": OVERVIEW_STATUS[result.status],
        "source": result.source,
        "version": result.version,
        "fingerprint": result.fingerprint,
    }
    return export_context, files, manifest


def _render_overview(
    source: AcademicSource,
    filters: AnalysisFilters,
    branding: Branding,
    generated_at: datetime,
    export_context: dict[str, str],
    prefix: str,
) -> tuple[dict[str, bytes | Callable[[], bytes]], dict[str, str]]:
    if "register" not in source.available:
        st.error(
            "Análise Geral dos professores indisponível: o cadastro docente não pôde "
            "ser consultado neste snapshot."
        )
        return R01_UNAVAILABLE
    result, unmatched = _overview_of(source, filters)
    export_context, files, manifest = _overview_files(result, generated_at, export_context)
    notes = [*R01_REFERENCE, *result.warnings]
    if unmatched:
        notes.insert(
            0,
            "Seleções sem correspondência no cadastro atual não acrescentam vínculos. "
            "O histórico mantém seu domínio e sua referência próprios.",
        )
    with st.container(horizontal=True, vertical_alignment="center"):
        st.subheader("Análise Geral dos professores")
        info_button(notes, key=f"{prefix}-R01")
    if result.status == "partial":
        st.caption("Situação: Parcial — composição calculada; fonte de Horas Reais indisponível.")
    st.write(result.narrative)
    if result.total is not None:
        render_faculty_metric(result, prefix=prefix)
    files.update(
        render_composition(result, branding, prefix=f"{prefix}_r01", export_context=export_context)
    )
    render_faculty_details(result)
    return files, manifest


def _quality_csv(checks, source: AcademicSource, export_context: dict[str, str]) -> bytes:
    quality_rows = [asdict(c) for c in checks]
    return _write(
        [["Contexto", key, value] for key, value in export_context.items()]
        + [[]]
        + [["Natureza", "Snapshot", *quality_rows[0]]]
        + [
            [nature(source.faculty.source), source.fingerprint, *row.values()]
            for row in quality_rows
        ]
    )


def complete_report_pdf(settings: Settings, branding: Branding, scope: OrganisationScope) -> bytes:
    """PDF do recorte inicial com Pagantes x Bolsistas na origem institucional."""
    source = load_academic_source(settings, **scope.source_arguments)
    filters = default_filters(source)
    generated_at = datetime.now(UTC)
    export_context = {
        "Execução": str(uuid4()),
        **filter_descriptions(scope, source, filters),
        "Extração (UTC)": generated_at.isoformat(),
        "Cálculo (UTC)": generated_at.isoformat(),
        "Versão dos dados": source.faculty.version,
        "Snapshot acadêmico": source.fingerprint,
        "Atualização da fonte": "não disponível",
    }
    results = calculate_selected(COMPLETE_CODES, source, filters, scope)
    if is_institutional(source.faculty.source):
        results = (*results, _report_payments(_configured_report_payments(settings, source), scope))
    files: dict[str, bytes | Callable[[], bytes]] = {
        "conferencias-programadas.csv": _quality_csv(inspect_source(source), source, export_context)
    }
    if "register" in source.available:
        overview, _ = _overview_of(source, filters)
        r01_context, r01_files, manifest = _overview_files(overview, generated_at, export_context)
        files |= r01_files | composition_pngs(overview, branding, r01_context)
    else:
        unavailable, manifest = R01_UNAVAILABLE
        files |= unavailable
    package = report_zip(
        results,
        generated_at,
        _report_pngs(results, branding, export_context),
        {name: data() if callable(data) else data for name, data in files.items()},
        export_context,
        additional_analyses=(manifest,),
    )
    return report_pdf(package, branding)


def _report_pngs(
    results: tuple[CalculatedAnalysis, ...], branding: Branding, context: dict[str, str]
) -> dict[str, bytes]:
    return {
        f"{export_folder(result.kind)}/grafico-{index + 1}.png": _chart_png(
            result, spec, branding, _chart_context(result, spec, context)
        )()
        for result in results
        for index, spec in _visible_charts(result)
    }


def _configured_report_payments(settings: Settings, source: AcademicSource) -> Path | None:
    from vrac.student_scholarships_ui import configured_extract

    if not is_institutional(source.faculty.source):
        return None
    return configured_extract(settings, "VRAC_PAGANTES_BOLSISTAS_TSV")


def _report_payments(path: Path | None, scope: OrganisationScope) -> CalculatedAnalysis:
    """Consulta o escopo de Alunos em cada exportação e usa a cobertura do extrato."""
    from vrac.db.institutional_payments import read_published_payments
    from vrac.db.institutional_students import load_options

    try:
        access = load_options()
        extract = (
            read_payments(path) if path is not None else read_published_payments(access.departments)
        )
        allowed = set(extract.departments_for(access.departments))
        departments = tuple(d for d in scope.departments if d in allowed)
        if not departments:
            raise PaymentsError("Sem acesso a Pagantes x Bolsistas nos departamentos do recorte.")
        coverage = extract.counts_for(departments)
        if not coverage:
            raise PaymentsError("Nenhum semestre disponível nos departamentos do recorte.")
        return calculate_payments(
            extract, access.departments, departments, min(coverage), max(coverage)
        )
    except (DemoDataError, PaymentsError) as error:
        return CalculatedAnalysis(
            kind=PAYMENTS_KIND,
            title=PAYMENTS_TITLE,
            status="Bloqueado",
            department="Indisponível",
            filters=AnalysisFilters("", "", ""),
            source=LOCAL_PAYMENTS_SOURCE if path is not None else SUPABASE_PAYMENTS_SOURCE,
            version="Não disponível",
            fingerprint="",
            metrics=(),
            tables=(),
            charts=(),
            notes=(),
            narrative=str(error),
        )


def calculate_selected(
    codes: tuple[str, ...],
    source: AcademicSource,
    filters: AnalysisFilters,
    scope: OrganisationScope,
) -> tuple[CalculatedAnalysis, ...]:
    """Análises do recorte; alunos institucionais vêm da mesma consulta da aba Alunos."""
    return tuple(
        _institutional_students(source, filters, scope)
        if code == "R06" and is_institutional(source.faculty.source)
        else calculate(AnalysisKind(code), source, filters)
        for code in codes
        if code != "R01"
    )


def _institutional_students(
    source: AcademicSource, filters: AnalysisFilters, scope: OrganisationScope
) -> CalculatedAnalysis:
    """Análise Geral de alunos com os filtros iniciais do painel e o acesso próprio de alunos."""
    from vrac.db import institutional_students as students

    try:
        options = students.load_options()
        departments = tuple(d for d in scope.departments if d in options.departments)
        if not departments:
            raise DemoDataError("Sem acesso a alunos nos departamentos deste recorte.")
        facets = students.load_filters(options, departments)
        selected = {}
        for field in students.DEFAULT_EXCLUDED:
            indexes = students.default_selection(field, facets[field])
            if indexes is not None:
                selected[field] = [facets[field][index] for index in indexes]
        return students.calculate(
            options, departments, options.start, options.end, selected, facets["curso"]
        )
    except DemoDataError as error:
        return blocked(AnalysisKind.STUDENTS, source, filters, str(error))


def _analysis_title(code: str) -> str:
    if code == PAYMENTS_KIND:
        return PAYMENTS_TITLE
    return TITLES.get(code, "Análise Geral dos professores")


EXPORT_NOTES = (
    "PDF: resultados, gráficos e textos em formato de apresentação, com o recorte e a "
    "origem dos dados na capa.",
    "Carga horária inclui o anexo de disciplinas por professor, com nomes fictícios.",
    "ZIP: todas as tabelas (CSV), gráficos (PNG) e conferências, para quem precisa "
    "refazer ou conferir os números.",
    "Relatório completo: calcula todas as análises do mesmo departamento com o "
    "intervalo completo e os filtros iniciais.",
    "Análises sem fonte disponível aparecem como bloqueadas, com o motivo.",
)
EXPORT_NOTES_WITHOUT_PDF = (
    "ZIP: tabelas (CSV) e gráficos (PNG) deste resultado, com filtros, origem e lote em "
    "cada arquivo.",
    "Cada gráfico também tem o próprio PNG, e cada tabela o próprio CSV.",
    "PDF ainda indisponível nesta análise: o modelo atual não reproduz todos os filtros "
    "aplicados, como subnível, situação atual e centro.",
)


def export_box(
    target,
    *,
    prefix: str,
    available: tuple[str, ...],
    package: Callable[[tuple[str, ...] | None], bytes],
    branding: Branding,
    generated_at: datetime,
    complete: Callable[[], bytes] | None = None,
    pdf: bool = True,
) -> None:
    """Bloco único de exportação, no topo dos resultados de todas as telas.

    Um clique por arquivo: PDF e ZIP são montados no clique, a partir do mesmo pacote.
    Sem PDF, o bloco mantém o mesmo lugar e aparência, só com o ZIP.
    """
    pdf_key = f"{prefix}_pdf_analyses"
    if pdf_key in st.session_state:
        st.session_state[pdf_key] = [k for k in st.session_state[pdf_key] if k in available]
    stamp = f"{generated_at:%Y%m%d-%H%M%S}"
    with target, st.container(border=True, key=f"vrac-export-{prefix}"):
        with card_header("Baixar relatório", key=f"export-{prefix}"):
            info_button(
                EXPORT_NOTES if pdf else EXPORT_NOTES_WITHOUT_PDF,
                key=f"{prefix}-export",
                title="O que cada arquivo traz",
            )
        if not pdf:
            download_button(
                "Baixar dados (ZIP)",
                package,
                file_name=f"vrac-analises-{stamp}.zip",
                mime="application/zip",
                key=f"{prefix}_download_all",
                icon=":material/folder_zip:",
                on_click="ignore",
            )
            return
        if len(available) > 1:
            chosen = tuple(
                st.pills(
                    "Análises no PDF",
                    available,
                    selection_mode="multi",
                    default=None if pdf_key in st.session_state else available,
                    format_func=_analysis_title,
                    key=pdf_key,
                    help="Clique para tirar ou incluir uma análise do PDF.",
                )
            )
        else:
            chosen = available
        with st.container(horizontal=True, vertical_alignment="center"):
            if chosen:
                download_button(
                    "Baixar PDF",
                    lambda: report_pdf(package(chosen), branding, selected=chosen),
                    file_name=f"vrac-{'-'.join(chosen)}-{stamp}.pdf",
                    mime="application/pdf",
                    key=f"{prefix}_download_pdf_" + "_".join(chosen),
                    type="primary",
                    icon=":material/picture_as_pdf:",
                    on_click="ignore",
                )
            download_button(
                "Baixar dados (ZIP)",
                package,
                file_name=f"vrac-analises-{stamp}.zip",
                mime="application/zip",
                key=f"{prefix}_download_all",
                icon=":material/folder_zip:",
                on_click="ignore",
            )
            if complete is not None and not set(COMPLETE_CODES) <= set(available):
                download_button(
                    "Relatório completo (PDF)",
                    complete,
                    file_name=f"vrac-relatorio-completo-{stamp}.pdf",
                    mime="application/pdf",
                    key=f"{prefix}_complete_report",
                    type="tertiary",
                    on_click="ignore",
                )
        if not chosen:
            st.caption("Escolha ao menos uma análise para liberar o PDF; o ZIP segue disponível.")


def workbench(
    settings: Settings,
    branding: Branding,
    options: DemoOptions,
    *,
    codes: tuple[str, ...],
    label: str,
    prefix: str = "suite",
    active: bool = True,
) -> None:
    """Recorte, filtros e resultados das análises escolhidas na aba.

    A base é lida automaticamente quando a aba está aberta; fora dela, só o recorte
    é desenhado, para preservar as escolhas sem consultar a origem.
    """
    kinds = frozenset(codes)
    with st.container(key=f"vrac-panel-{prefix}-filters"):
        step(1, "Defina o recorte")
        try:
            hierarchy = load_department_hierarchy(settings)
        except DemoDataError as error:
            _clear(source=True, prefix=prefix)
            st.error(str(error))
            return
        scope = organisation_filters(
            hierarchy, prefix=prefix, department_label="Departamento das análises"
        )
        source_key = (settings.data_mode, settings.demo_source, scope)
        if st.session_state.get(f"{prefix}_source_key") != source_key:
            _clear(source=True, prefix=prefix)
            st.session_state[f"{prefix}_source_key"] = source_key
        if active and f"{prefix}_source" not in st.session_state:
            try:
                with st.spinner("Lendo as fontes autorizadas..."):
                    st.session_state[f"{prefix}_source"] = load_academic_source(
                        settings, **scope.source_arguments
                    )
                    st.session_state[f"{prefix}_loaded_at"] = datetime.now(UTC)
            except (DemoDataError, ValueError) as error:
                st.error(str(error))
                return
        source: AcademicSource | None = st.session_state.get(f"{prefix}_source")
        if source is None:
            return
        loaded_at = st.session_state[f"{prefix}_loaded_at"]
        with st.container(horizontal=True, vertical_alignment="center"):
            st.caption(f"Dados da origem selecionada lidos em {loaded_at:%d/%m/%Y %H:%M:%S} UTC.")
            info_button(source.errors, key=f"{prefix}-fonte", title="Sobre os dados desta origem")
            # O clique descarta a base; a aba aberta lê de novo na mesma execução.
            st.button(
                "Atualizar dados",
                key=f"{prefix}_load",
                type="tertiary",
                on_click=_clear,
                kwargs={"source": True, "prefix": prefix},
                help=(
                    "Lê novamente somente a origem selecionada. "
                    "Uma atualização remove o cálculo anterior."
                ),
            )
        checks = inspect_source(source)
        step(2, "Refine os filtros, se precisar, e calcule")
        filters = _filters(source, kinds, prefix)
        descriptions = filter_descriptions(scope, source, filters)
        key = (codes, source.fingerprint, filters)
        if st.session_state.get(f"{prefix}_result_key") != key:
            _clear(prefix=prefix)
        with st.container(horizontal=True, vertical_alignment="center"):
            run = st.button("Calcular resultados", type="primary", key=f"{prefix}_run")
            st.button(
                "Limpar filtros",
                key=f"{prefix}_reset_filters",
                type="tertiary",
                on_click=_reset_filters,
                args=(prefix,),
                help="Restaura o intervalo completo e as seleções iniciais, "
                "mantendo a base carregada.",
            )
        run = st.session_state.pop(f"{prefix}_autorun", False) or run
        review, quality = st.columns(2, gap="medium")
        with review, st.expander("Conferir filtros selecionados", expanded=False):
            filter_review(descriptions)
        with quality, st.expander("Qualidade e cobertura dos dados", expanded=False):
            st.caption(
                "Conferências sobre o snapshot completo, antes dos filtros de análise; "
                "não aprovam regras institucionais."
            )
            st.dataframe(
                pd.DataFrame(
                    [
                        {
                            "Código": c.identifier,
                            "Motivo para conferência": c.description,
                            "Evidência: ocorrências": c.count,
                            "Tipo": c.level,
                            "Limitação e tratamento": c.consequence,
                        }
                        for c in checks
                    ]
                ).map(_format),
                hide_index=True,
                width="stretch",
            )
    if run:
        try:
            with st.spinner("Calculando as análises..."):
                results = calculate_selected(codes, source, filters, scope)
                st.session_state[f"{prefix}_results"] = results
                st.session_state[f"{prefix}_result_key"] = key
                st.session_state[f"{prefix}_generated"] = datetime.now(UTC)
                st.session_state[f"{prefix}_execution_id"] = str(uuid4())
        except ValueError as error:
            _clear(prefix=prefix)
            st.error(str(error))
            return
    results = st.session_state.get(f"{prefix}_results")
    if results is None:
        with st.container(key=f"vrac-empty-{prefix}"):
            st.info(
                "Recorte pronto. Clique em Calcular resultados para ver os gráficos "
                "e liberar os arquivos deste recorte."
            )
        return
    generated_at = st.session_state[f"{prefix}_generated"]
    panel = st.container(key=f"vrac-panel-{prefix}-results")
    panel.subheader("Resultados calculados")
    panel.caption(
        f"Recorte: {scope.label} · {filters.first_period} a {filters.last_period}. "
        "Os resultados abaixo correspondem ao último cálculo com estes filtros."
    )
    with panel:
        used_filters(
            descriptions,
            f"Versão dos dados: {source.faculty.version} · snapshot {source.fingerprint[:12]} · "
            f"extração {loaded_at:%d/%m/%Y %H:%M:%S} UTC · "
            f"cálculo {generated_at:%d/%m/%Y %H:%M:%S} UTC · atualização da fonte: não disponível",
        )
    export_context = {
        "Execução": st.session_state[f"{prefix}_execution_id"],
        **descriptions,
        "Extração (UTC)": loaded_at.isoformat(),
        "Cálculo (UTC)": generated_at.isoformat(),
        "Versão dos dados": source.faculty.version,
        "Snapshot acadêmico": source.fingerprint,
        "Atualização da fonte": "não disponível",
    }
    export_slot = panel.container()
    show_overview = "R01" in kinds
    labels = (["Análise Geral dos professores"] if show_overview else []) + [
        r.title for r in results
    ]
    # Uma análise só dispensa abas internas; várias ficam lado a lado.
    tabs = panel.tabs(labels) if len(labels) > 1 else [panel.container()]
    files, images = {}, {}
    files["conferencias-programadas.csv"] = _quality_csv(checks, source, export_context)
    overview_manifest = None
    if show_overview:
        with tabs[0]:
            overview_files, overview_manifest = _render_overview(
                source, filters, branding, generated_at, export_context, prefix
            )
            files.update(overview_files)
    for tab, result in zip(tabs[1:] if show_overview else tabs, results, strict=True):
        with tab:
            images.update(
                _render_result(
                    result, branding, generated_at, prefix=prefix, export_context=export_context
                )
            )

    full_report = kinds == set(COMPLETE_CODES)
    payments_path = _configured_report_payments(settings, source) if full_report else None
    payments_enabled = full_report and (
        payments_path is not None or is_institutional(source.faculty.source)
    )

    def package(include: tuple[str, ...] | None = None) -> bytes:
        """Montado no clique: desenha os gráficos só para quem pedir o pacote."""
        folders = {export_folder(code) for code in include or ()}

        def included(name: str) -> bool:
            return include is None or name.split("/", 1)[0] in folders

        packaged_results = tuple(r for r in results if include is None or r.kind in include)
        pngs = {name: build() for name, build in images.items() if included(name)}
        if payments_enabled and include is not None and PAYMENTS_KIND in include:
            payments = _report_payments(payments_path, scope)
            packaged_results = (*packaged_results, payments)
            pngs.update(_report_pngs((payments,), branding, export_context))
        return report_zip(
            packaged_results,
            generated_at,
            pngs,
            {
                name: data() if callable(data) else data
                for name, data in files.items()
                if included(name)
            },
            export_context,
            additional_analyses=(overview_manifest,)
            if overview_manifest and (include is None or "R01" in include)
            else (),
        )

    export_box(
        export_slot,
        prefix=prefix,
        available=(
            *(("R01",) if show_overview else ()),
            *(str(r.kind) for r in results),
            *((PAYMENTS_KIND,) if payments_enabled else ()),
        ),
        package=package,
        branding=branding,
        generated_at=generated_at,
        complete=lambda: complete_report_pdf(settings, branding, scope),
    )
    status = "; ".join(
        ([f"{ANALYSIS_NAMES['R01']}: {overview_manifest['status']}"] if overview_manifest else [])
        + [f"{r.kind}: {r.status}" for r in results]
    )
    _render_verification(settings, label, kinds, scope, filters, source, prefix)
    render_feedback(
        st.session_state[f"{prefix}_execution_id"], label, status, generated_at, prefix=prefix
    )
    if run:
        scroll_to(f"vrac-panel-{prefix}-results")


def _render_verification(
    settings: Settings,
    label: str,
    kinds: frozenset[str],
    scope: OrganisationScope,
    filters: AnalysisFilters,
    source: AcademicSource,
    prefix: str,
) -> None:
    from vrac.db.synthetic_postgres import query_missing_classification

    if "R04" not in kinds:
        return
    if settings.demo_source == DemoSource.SUPABASE:
        st.caption(
            "E01 experimental disponível somente na base local; "
            "conferências do snapshot preservadas."
        )
        return

    with st.expander("Pontos para conferência adicionais — experimento sintético"):
        st.caption(
            "As dez conferências de qualidade acima usam o snapshot já carregado. "
            "Este aprofundamento pode consultar novamente o PostgreSQL sintético; "
            "a identidade local simulada não substitui acesso institucional."
        )
        st.write(
            "E01 v1 · Classificação ausente em alocações no semestre e departamentos "
            "selecionados. A consulta é experimental, sem regra institucional aprovada. "
            "Limites: uma verificação, até cinco departamentos e 5.000 alocações; "
            "até 61 comandos de leitura incluindo a revalidação, com até 5 segundos por comando."
        )
        enabled = st.checkbox("Habilitar E01 para esta demonstração", key=f"{prefix}_check_enable")
        mode = st.radio(
            "Modo de execução", ("Sob aprovação", "Automático"), key=f"{prefix}_check_mode"
        )
        session = st.session_state.setdefault(f"{prefix}_verification", VerificationSession())
        context = Context(
            identity=IDENTITY,
            analysis=label,
            filters=filters,
            department=scope.label,
            departments=scope.departments,
            source_arguments=tuple(sorted(scope.source_arguments.items())),
            reference=source.fingerprint,
        )
        session.select(context)
        applicable = "allocations" in source.available
        outcome = session.run(
            settings,
            automatic=False,
            enabled=frozenset(),
            applicable=applicable,
            query=lambda ctx: query_missing_classification(settings, ctx),
        )
        existing = session.outcomes.get(RULE_ID)
        if existing is not None:
            outcome = existing
        if enabled and mode == "Sob aprovação" and outcome.status == Status.SUGGESTED:
            approve, decline = st.columns(2)
            if approve.button("Autorizar consulta experimental", key=f"{prefix}_check_approve"):
                session.decide(True)
                outcome = session.outcomes[RULE_ID]
            if decline.button("Recusar consulta", key=f"{prefix}_check_decline"):
                session.decide(False)
                outcome = session.outcomes[RULE_ID]
        execute = enabled and mode == "Automático"
        if enabled and mode == "Sob aprovação" and outcome.status == Status.APPROVED:
            execute = st.button("Executar consulta autorizada", key=f"{prefix}_check_execute")
        if execute:
            outcome = session.run(
                settings,
                automatic=mode == "Automático",
                enabled=frozenset({RULE_ID}),
                applicable=applicable,
                query=lambda ctx: query_missing_classification(settings, ctx),
            )
        st.write(f"Estado: **{outcome.status.value}**. {outcome.reason}")
        if outcome.evidence:
            st.write(f"Evidência: {outcome.evidence}")
        if outcome.limitation:
            st.write(f"Limitação: {outcome.limitation}")
