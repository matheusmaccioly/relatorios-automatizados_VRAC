"""Leitura agregada da Análise Geral; eventos individuais não chegam à interface."""

import hashlib
import json
from dataclasses import dataclass
from uuid import UUID

from vrac.analyses.academic import (
    ENROLLED_BY_COURSE_NOTE,
    ENROLLED_BY_COURSE_TITLE,
    STUDENT_CHART_TITLE,
    STUDENT_SERIES,
    AnalysisFilters,
    AnalysisKind,
    CalculatedAnalysis,
    ChartSpec,
    ResultTable,
)
from vrac.demo_data import DemoDataError
from vrac.dev.faculty_csv import DEPARTMENTS
from vrac.provenance import INSTITUTIONAL_SOURCE
from vrac.settings import DataMode
from vrac.supabase_auth import current_session

# Ordem e nomes dos filtros da página Análise Geral do painel; códigos ao final.
FILTERS = {
    "sigla_centro": "Centro",
    "curso": "Curso/Programa",
    "habilitacao": "Habilitação",
    "turno": "Turno",
    "forma_ingresso": "Forma de Ingresso",
    "nivel": "Nível",
    "subnivel": "Subnível",
    "situacao_atual": "Situação no Período Corrente",
    "curso_codigo": "Código do curso",
    "habilitacao_codigo": "Código da habilitação",
}
# Seleções salvas no painel: Nível NOT IN {Doutorado, Mestrado};
# Curso/Programa NOT IN {vazio, DOMÍNIO ADICIONAL}.
DEFAULT_EXCLUDED: dict[str, frozenset[str | None]] = {
    "nivel": frozenset({"Doutorado", "Mestrado"}),
    "curso": frozenset({None, "", "DOMÍNIO ADICIONAL"}),
}


def default_selection(field: str, values: tuple[str | None, ...]) -> list[int] | None:
    """Índices pré-selecionados como no painel; None mantém Todos."""
    excluded = DEFAULT_EXCLUDED.get(field, frozenset())
    if not any(value in excluded for value in values):
        return None
    return [index for index, value in enumerate(values) if value not in excluded]


SERIES = dict(
    zip(
        ("MATRICULADOS", "BOLSISTAS_MATRICULADOS", "FORMADOS", "INGRESSANTES"),
        STUDENT_SERIES,
        strict=True,
    )
)


# Uma curva por curso: acima deste limite o gráfico fica ilegível e não é montado.
MAX_COURSE_SERIES = 8


def course_label(value: str | None) -> str:
    if value is None:
        return "Não informado (nulo)"
    return value.strip() or "Em branco (texto vazio)"


def period_label(value: int) -> str:
    return f"{value // 10}.{value % 10}"


def periods(start: int, end: int) -> tuple[int, ...]:
    if (
        type(start) is not int
        or type(end) is not int
        or start > end
        or start % 10 not in (1, 2)
        or end % 10 not in (1, 2)
        or not 10001 <= start <= end <= 99992
        or end - start > 1000
    ):
        raise ValueError("Intervalo inválido.")
    return tuple(
        y * 10 + s
        for y in range(start // 10, end // 10 + 1)
        for s in (1, 2)
        if start <= y * 10 + s <= end
    )


@dataclass(frozen=True)
class StudentOptions:
    batch: str
    departments: tuple[str, ...]
    start: int
    end: int


def _rpc(
    name: str, params: dict | None = None, *, origin: str = "institucional_pseudonimizada"
) -> dict:
    try:
        session = current_session()
        if session.data_mode != DataMode.PSEUDONYMIZED:
            raise ValueError
        data = session.client.rpc(name, params or {}).execute().data
        if (
            not isinstance(data, dict)
            or data.get("synthetic") is not False
            or data.get("origin") != origin
        ):
            raise ValueError
        return data
    except Exception:
        raise DemoDataError(
            "Dados de alunos indisponíveis. Valide sua sessão e tente novamente."
        ) from None


def load_options() -> StudentOptions:
    try:
        data = _rpc("vrac_alunos_options")
        batch = str(UUID(data["batch"]))
        departments = data["departments"]
        if (
            not isinstance(departments, list)
            or not departments
            or len(set(departments)) != len(departments)
            # Mesma lista fechada dos docentes e do schema (inclui DIR desde a 0.1.5).
            or not set(departments) <= DEPARTMENTS
        ):
            raise ValueError
        periods(data["start"], data["end"])
        return StudentOptions(batch, tuple(departments), data["start"], data["end"])
    except Exception:
        raise DemoDataError("Nenhum lote de alunos disponível para seu acesso.") from None


def _scope(options: StudentOptions, departments: tuple[str, ...]) -> dict:
    if not departments or not set(departments) <= set(options.departments):
        raise DemoDataError("Selecione departamentos autorizados para alunos.")
    return {"p_carga": options.batch, "p_departamentos": list(departments)}


def load_filters(options: StudentOptions, departments: tuple[str, ...]) -> dict[str, tuple]:
    data = _rpc("vrac_alunos_filters", _scope(options, departments))
    try:
        values = data["filters"]
        if data["batch"] != options.batch or set(values) != set(FILTERS):
            raise ValueError
        if any(
            not isinstance(v, list) or any(x is not None and not isinstance(x, str) for x in v)
            for v in values.values()
        ):
            raise ValueError
        return {key: tuple(values[key]) for key in FILTERS}
    except Exception:
        raise DemoDataError("Filtros de alunos indisponíveis ou incompatíveis.") from None


def _counts(options: StudentOptions, params: dict, axis: tuple[int, ...]) -> dict:
    """(semestre, indicador) -> matrículas distintas, conferindo a resposta inteira."""
    data = _rpc("vrac_alunos_geral", params)
    try:
        if data["batch"] != options.batch or data["unit"] != "matriculas_distintas":
            raise ValueError
        lookup = {}
        for row in data["rows"]:
            key = row["periodo_eixo"], row["indicador"]
            if (
                key in lookup
                or key[0] not in axis
                or key[1] not in SERIES
                or type(row["quantidade"]) is not int
                or row["quantidade"] < 0
            ):
                raise ValueError
            lookup[key] = row["quantidade"]
    except Exception:
        raise DemoDataError("Resultados de alunos incompatíveis; cálculo descartado.") from None
    return lookup


def _by_course(
    options: StudentOptions,
    params: dict,
    axis: tuple[int, ...],
    courses: tuple[str | None, ...],
) -> tuple[ResultTable | None, str | None]:
    """Matriculados (MT e MC) por curso: a mesma consulta, um curso de cada vez.

    Mesmos eventos e filtros do recorte; só separa a série de matriculados por
    Curso/Programa, sem unir cursos pelo nome. Falha aqui não derruba a análise.
    """
    labels = tuple(course_label(course) for course in courses)
    if not courses or len(set(labels)) != len(labels):
        return None, None
    if len(courses) > MAX_COURSE_SERIES:
        return None, (
            f"Gráfico de matriculados por curso não montado: {len(courses)} cursos no recorte. "
            f"Selecione até {MAX_COURSE_SERIES} em Curso/Programa para ver uma curva por curso."
        )
    try:
        series = [
            _counts(options, params | {"p_filtros": params["p_filtros"] | {"curso": [c]}}, axis)
            for c in courses
        ]
    except DemoDataError:
        return None, "Matriculados por curso indisponíveis nesta consulta; demais séries mantidas."
    table = ResultTable(
        "enrolled_by_course",
        ENROLLED_BY_COURSE_TITLE,
        ("Semestre", *labels),
        tuple(
            (period_label(p), *(lookup.get((p, "MATRICULADOS")) for lookup in series)) for p in axis
        ),
        "matrículas acadêmicas distintas",
        ENROLLED_BY_COURSE_NOTE,
    )
    return table, None


def calculate(
    options: StudentOptions,
    departments: tuple[str, ...],
    start: int,
    end: int,
    filters: dict[str, list[str | None]],
    courses: tuple[str | None, ...] = (),
) -> CalculatedAnalysis:
    """Quatro séries da Análise Geral e, com `courses`, os matriculados por curso.

    `courses` são os valores de Curso/Programa disponíveis no recorte; quando o filtro de
    curso está preenchido, valem os cursos selecionados.
    """
    axis = periods(start, end)
    if not options.start <= start <= end <= options.end or not set(filters) <= set(FILTERS):
        raise DemoDataError("Recorte de alunos inválido.")
    if any(
        not isinstance(v, list)
        or not v
        or len(v) > 1000
        or any(x is not None and not isinstance(x, str) for x in v)
        for v in filters.values()
    ):
        raise DemoDataError("Filtros de alunos inválidos.")
    params = _scope(options, departments) | {"p_inicio": start, "p_fim": end, "p_filtros": filters}
    lookup = _counts(options, params, axis)
    by_course, course_note = (
        _by_course(options, params, axis, tuple(filters.get("curso", courses)))
        if lookup
        else (None, None)
    )
    columns = ("Semestre", *SERIES.values())
    table = ResultTable(
        "student_general",
        STUDENT_CHART_TITLE,
        columns,
        tuple((period_label(p), *(lookup.get((p, s)) for s in SERIES)) for p in axis),
        "matrículas acadêmicas distintas",
        "Ausência de evento não equivale a zero.",
    )
    notes = (
        "Origem institucional pseudonimizada; matrículas distintas não equivalem a pessoas únicas.",
        "Direito usa o código acadêmico JUR, exportado como DIR (mesma sigla dos docentes).",
        "Eventos classificados na extração conforme as quatro medidas da Análise Geral do PBIP.",
        "Processo seletivo e matrícula individual indisponíveis; forma de ingresso é outro filtro.",
        "Situação atual é cadastral. Ajustes individuais e conciliação com o painel "
        "permanecem pendentes.",
        "Ausências preservadas; sem interpolação, equivalência de cursos ou soma de subtotais.",
        *((course_note,) if course_note else ()),
    )
    return CalculatedAnalysis(
        AnalysisKind.STUDENTS,
        "Análise Geral dos alunos",
        "Calculado" if lookup else "Sem eventos no recorte",
        ", ".join(departments),
        AnalysisFilters(
            period_label(start),
            period_label(end),
            period_label(end),
            courses=tuple(
                v if v is not None else "Não informado (nulo)"
                for v in filters.get("curso_codigo", filters.get("curso", []))
            ),
            qualifications=tuple(
                v if v is not None else "Não informado (nulo)"
                for v in filters.get("habilitacao_codigo", filters.get("habilitacao", []))
            ),
            levels=tuple(
                v if v is not None else "Não informado (nulo)" for v in filters.get("nivel", [])
            ),
            shifts=tuple(
                v if v is not None else "Não informado (nulo)" for v in filters.get("turno", [])
            ),
            entry_kinds=tuple(
                v if v is not None else "Não informado (nulo)"
                for v in filters.get("forma_ingresso", [])
            ),
        ),
        INSTITUTIONAL_SOURCE,
        options.batch,
        hashlib.sha256(json.dumps(params, sort_keys=True, ensure_ascii=False).encode()).hexdigest(),
        (),
        (table, *((by_course,) if by_course else ())),
        (
            ChartSpec(table.key, STUDENT_CHART_TITLE, "Semestre", tuple(SERIES.values())),
            *(
                (ChartSpec(by_course.key, by_course.title, "Semestre", by_course.columns[1:]),)
                if by_course
                else ()
            ),
        ),
        notes,
        "Contagem de matrículas distintas por série e semestre, após os filtros selecionados.",
        "alunos-pbip-eventos-v1",
    )
