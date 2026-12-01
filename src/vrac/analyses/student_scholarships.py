"""Leitura local e cálculos agregados da página Análise Corrente de Bolsas."""

import csv
import hashlib
import io
import re
from collections import Counter, defaultdict
from collections.abc import Collection, Mapping
from dataclasses import dataclass
from pathlib import Path
from uuid import UUID

from vrac.analyses.academic import (
    SCHOLARSHIPS_KIND,
    AnalysisFilters,
    CalculatedAnalysis,
    ChartSpec,
    Metric,
    ResultTable,
    dimension_label,
    period_label,
)
from vrac.department_hierarchy import INSTITUTIONAL_CENTERS
from vrac.provenance import LOCAL_SCHOLARSHIPS_SOURCE

COLUMNS = (
    "tipo_registro",
    "aluno_id",
    "periodo",
    "departamento_curso",
    "centro",
    "nivel_periodo",
    "curso_codigo_periodo",
    "curso_periodo",
    "habilitacao_codigo_periodo",
    "habilitacao_periodo",
    "turno_codigo_periodo",
    "nivel_cadastro",
    "curso_codigo_cadastro",
    "curso_cadastro",
    "habilitacao_codigo_cadastro",
    "habilitacao_cadastro",
    "forma_ingresso_cadastro",
    "periodo_ingresso_cadastro",
    "situacao_codigo_cadastro",
    "situacao_cadastro",
    "ano_movimento",
    "mes_movimento",
    "setor",
    "grupo_bolsa",
    "tipo_bolsa",
    "percentual_bolsa",
)
ACADEMIC_FILTERS = {
    "centro": "Centro da situação no período",
    "curso": "Curso/Programa",
    "habilitacao": "Habilitação",
    "turno": "Turno",
    "forma_ingresso": "Forma de Ingresso",
    "nivel": "Nível",
    "subnivel": "Subnível",
    "periodo_ingresso": "Período de Ingresso",
    "situacao": "Situação no Período Corrente",
}
MOVEMENT_FILTERS = {"setor": "Setor da bolsa", "tipo": "Tipo da bolsa"}
TITLE = "Análise Corrente de Bolsas"
QUESTION = "Como se distribuem as bolsas no período corrente?"
DESCRIPTION = "Movimentos de bolsa e proporção de matrículas com bolsa no recorte selecionado."
COUNT = "Registros de bolsa"
UNIT = "registros de bolsa"
ENROLLMENTS = "matrículas distintas"
MONTHS = ("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez")
LEVELS = {"1": "Graduação", "2": "Mestrado", "3": "Doutorado", "4": "Aluno Extraordinário"}
SHIFTS = {"D": "Diurno", "N": "Noturno", "I": "Integral"}
# Substituições do Nome Curso (Visual), na ordem aplicada pelo modelo de referência.
PPG_NAMES = (
    "PROGRAMA DE POS-GRADUACAO",
    "PROGRMA DE POS-GRADUACAO",
    "PROG DE POS-GRADUACAO",
    "PROGRAMA DE PPGD",
    "PROGRAMA DE POS-GRAD.",
    "PROG DE POS-GRAD",
    "PROR POS-GRAD",
    "PROGR PPGD",
    "PROG PPGD",
    "PROGR POS-GRAD",
    "PROG POS-GRAD",
    "POS-GRADUCACAO",
    "POS-GRADUACÃO",
    "POS-GRADUCAO",
    "PPGDUAÇÃO",
    "PPGDUACAO",
    "POS-GRADUAÇÃO",
    "POS-GRADUACAO",
    "POS-GRA",
)
# A ordem decrescente é a do funil no painel; branco permanece separado de 0%.
BANDS = (
    (100, 100),
    (91, 99),
    (81, 90),
    (71, 80),
    (61, 70),
    (51, 60),
    (50, 50),
    (41, 49),
    (31, 40),
    (21, 30),
    (11, 20),
    (1, 10),
    (0, 0),
)
MAX_EXTRACT_BYTES = 50 * 1024 * 1024

type Dimension = str | None
type Selections = Mapping[str, tuple[Dimension, ...]]
type CourseKey = tuple[Dimension, Dimension]
type Entry = tuple[Dimension, Dimension, Dimension, Dimension, Dimension]


class ScholarshipDataError(ValueError):
    """Extrato ausente ou incompatível. A mensagem não contém dados do arquivo."""


def _text(value: str) -> Dimension:
    return None if value == "NULL" else value


def _trim(value: str) -> str:
    return re.sub(r" +", " ", value.strip(" "))


def _course_name(value: Dimension) -> Dimension:
    if value is None:
        return None
    for name in PPG_NAMES:
        value = value.replace(name, "PPG")
    return _trim(value)


def _sublevel(code: str, course: Dimension, qualification: Dimension) -> Dimension:
    """Regras do Subnível no cadastro acadêmico do painel."""
    course = _trim(course or "").upper()
    qualification = _trim(qualification or "").upper()
    if code == "1":
        if any(
            token in text
            for text in (course, qualification)
            for token in ("TECNÓLOGO", "TECNOLOGO")
        ):
            return "Tecnólogo"
        words = set(re.split(r"[ .\-/(),]+", qualification))
        if (
            "LICENCIAT" in qualification
            or "LICENCIAD" in qualification
            or words & {"LICENC", "LICEN", "LIC"}
        ):
            return "Licenciatura"
        return "Bacharelado"
    if code in {"2", "3"}:
        professional_master = code == "2" and any(
            token in qualification
            for token in (
                "ANALISE E GESTAO DE POLITICAS INTERNACIONAIS",
                "ANÁLISE E GESTÃO DE POLÍTICAS INTERNACIONAIS",
            )
        )
        return (
            "Profissional"
            if "PROFISSIONAL" in qualification or professional_master
            else "Acadêmico"
        )
    return None


def _course_key(course: Dimension, qualification: Dimension) -> CourseKey:
    return (
        None if course is None else _trim(course).upper(),
        None if qualification is None else _trim(qualification).upper(),
    )


@dataclass(frozen=True, slots=True)
class _Enrollment:
    student: UUID
    department: str
    values: Mapping[str, Dimension]
    course: CourseKey
    qualification: CourseKey


@dataclass(frozen=True, slots=True)
class _Movement:
    student: UUID
    month: int
    sector: Dimension
    group: Dimension
    kind: Dimension
    percentage: int | None


@dataclass(frozen=True, slots=True)
class ScholarshipData:
    period: int
    fingerprint: str
    population: tuple[_Enrollment, ...]
    movements: tuple[_Movement, ...]

    @property
    def departments(self) -> tuple[str, ...]:
        return tuple(sorted({row.department for row in self.population}))

    @property
    def months(self) -> tuple[int, ...]:
        return tuple(sorted({row.month for row in self.movements}))

    @property
    def missing_months(self) -> tuple[int, ...]:
        return missing_months(self.period, self.months)


def missing_months(period: int, observed: tuple[int, ...]) -> tuple[int, ...]:
    start = 1 if period % 10 == 1 else 7
    return tuple(month for month in range(start, start + 6) if month not in observed)


def catalog_values(row: Mapping[str, Dimension]) -> tuple[Dimension, str, Dimension]:
    code = _trim(row["nivel_cadastro"] or "")
    return (
        _course_name(row["curso_cadastro"]),
        LEVELS.get(code, "Não Definido"),
        _sublevel(code, row["curso_cadastro"], row["habilitacao_cadastro"]),
    )


def course_key(row: Mapping[str, Dimension], reference: str) -> CourseKey:
    return _course_key(row[f"curso_codigo_{reference}"], row[f"habilitacao_codigo_{reference}"])


def base_dimensions(row: Mapping[str, Dimension]) -> dict[str, Dimension]:
    status, status_name = row["situacao_codigo_cadastro"], row["situacao_cadastro"]
    entry_period = row["periodo_ingresso_cadastro"]
    return {
        "centro": row["centro"],
        "habilitacao": row["habilitacao_periodo"],
        "turno": SHIFTS.get(row["turno_codigo_periodo"] or "", "Em Branco"),
        "forma_ingresso": row["forma_ingresso_cadastro"],
        "periodo_ingresso": period_label(int(entry_period))
        if entry_period and re.fullmatch(r"[0-9]{4}[12]", entry_period)
        else entry_period,
        "situacao": f"{status or ''} - {status_name or ''}"
        if status is not None or status_name is not None
        else None,
    }


@dataclass(frozen=True, slots=True)
class ScholarshipExtract:
    period: int
    fingerprint: str
    enrollment_rows: tuple[tuple[UUID, dict[str, Dimension]], ...]
    movements: tuple[_Movement, ...]
    membership: dict[UUID, str]


def _enrollments(rows: Collection[tuple[UUID, dict[str, Dimension]]]) -> tuple[_Enrollment, ...]:
    """Dimensões calculadas do período, ligadas ao cadastro por curso e habilitação."""
    catalog: dict[CourseKey, tuple[Dimension, Dimension, Dimension]] = {}
    for _, row in rows:
        key = course_key(row, "cadastro")
        values: tuple[Dimension, Dimension, Dimension] = catalog_values(row)
        # O PBIP usa MAXX dos valores não nulos da chave. O extrato cobre o cadastro do recorte.
        if key in catalog:
            values = tuple(
                max((v for v in pair if v is not None), default=None)
                for pair in zip(catalog[key], values, strict=True)
            )
        catalog[key] = values

    result = []
    for student, row in rows:
        course = course_key(row, "periodo")
        name, level, sublevel = catalog.get(course, (None, None, None))
        department = row["departamento_curso"]
        assert department is not None  # validado na leitura
        result.append(
            _Enrollment(
                student,
                department,
                base_dimensions(row) | {"curso": name, "nivel": level, "subnivel": sublevel},
                (row["curso_codigo_cadastro"], _course_name(row["curso_cadastro"])),
                (row["habilitacao_codigo_cadastro"], row["habilitacao_cadastro"]),
            )
        )
    return tuple(result)


def read_extract(path: Path) -> ScholarshipExtract:
    """Validar o layout do extrato, o período e a integridade dos vínculos."""
    population = []
    movements = []
    membership: dict[UUID, str] = {}
    period: int | None = None
    try:
        if path.suffix.casefold() != ".csv":
            raise ValueError
        with path.open("rb") as stream:
            raw = stream.read(MAX_EXTRACT_BYTES + 1)
        if not raw or len(raw) > MAX_EXTRACT_BYTES or b"\0" in raw:
            raise ValueError
        reader = csv.reader(
            io.StringIO(raw.decode("utf-8-sig"), newline=""), delimiter=";", strict=True
        )
        for i, fields in enumerate(reader):
            if i == 0 and tuple(fields) == COLUMNS:
                continue
            row = dict(zip(COLUMNS, map(_text, fields), strict=True))
            student = UUID(fields[1])
            row_period = int(fields[2])
            if (
                student.version != 4
                or not 10001 <= row_period <= 99992
                or row_period % 10 not in {1, 2}
            ):
                raise ValueError
            if period is not None and row_period != period:
                raise ValueError
            period = row_period
            if fields[0] == "POPULACAO":
                department = fields[3]
                if (
                    department not in INSTITUTIONAL_CENTERS
                    or any(value not in {"NULL", ""} for value in fields[20:])
                    or membership.setdefault(student, department) != department
                ):
                    raise ValueError
                population.append((student, row))
            elif fields[0] == "MOVIMENTO":
                month = int(fields[21])
                if (
                    int(fields[20]) != period // 10
                    or not 1 <= month <= 12
                    or (1 if month <= 6 else 2) != period % 10
                    or any(value not in {"NULL", ""} for value in fields[3:20])
                ):
                    raise ValueError
                percent = row["percentual_bolsa"]
                movements.append(
                    _Movement(
                        student,
                        month,
                        row["setor"],
                        row["grupo_bolsa"],
                        row["tipo_bolsa"],
                        None if percent is None else int(percent),
                    )
                )
            else:
                raise ValueError
        if (
            period is None
            or not membership
            or any(row.student not in membership for row in movements)
        ):
            raise ValueError
    except (OSError, ValueError, csv.Error, IndexError):
        raise ScholarshipDataError(
            "O arquivo local de bolsas está ausente ou tem formato incompatível."
        ) from None

    return ScholarshipExtract(
        period, hashlib.sha256(raw).hexdigest(), tuple(population), tuple(movements), membership
    )


def read_scholarships(path: Path, authorized: Collection[str]) -> ScholarshipData:
    extract = read_extract(path)
    population = tuple(
        row for row in extract.enrollment_rows if extract.membership[row[0]] in authorized
    )
    if not population:
        raise ScholarshipDataError(
            "Nenhum departamento do arquivo local está disponível para seu acesso."
        )
    return ScholarshipData(
        extract.period,
        extract.fingerprint,
        _enrollments(population),
        tuple(row for row in extract.movements if extract.membership[row.student] in authorized),
    )


def ordered_dimensions(values: Collection[Dimension]) -> tuple[Dimension, ...]:
    return tuple(
        sorted(set(values), key=lambda v: (v is None, dimension_label(v).casefold(), v or ""))
    )


def facets(data: ScholarshipData, departments: Collection[str]) -> dict[str, tuple[Dimension, ...]]:
    population = [row for row in data.population if row.department in departments]
    students = {row.student for row in population}
    movements = [row for row in data.movements if row.student in students]
    return {
        key: ordered_dimensions([row.values[key] for row in population]) for key in ACADEMIC_FILTERS
    } | {
        "setor": ordered_dimensions([row.sector for row in movements]),
        "tipo": ordered_dimensions([row.kind for row in movements]),
    }


def month_label(period: int, month: int) -> str:
    return f"{MONTHS[month - 1]}/{period // 10}"


def _band_label(low: int, high: int) -> str:
    return f"{low}%" if low == high else f"{low}% - {high}%"


def _bands(totals: Mapping[int | None, int]) -> ResultTable:
    counts = dict(totals)
    rows = [
        (_band_label(lo, hi), sum(counts.pop(p, 0) for p in range(lo, hi + 1))) for lo, hi in BANDS
    ]
    missing = counts.pop(None, 0)
    rows += [("Outro", sum(counts.values())), (dimension_label(None), missing)]
    return ResultTable(
        "faixas",
        "Bolsas por faixa percentual",
        ("Faixa percentual", COUNT),
        tuple(row for row in rows if row[1]),
        UNIT,
        "Faixas do painel. Os valores nulos ficam em uma categoria própria.",
    )


def _group_table(counts: Mapping[tuple[Dimension, Dimension], int]) -> ResultTable:
    groups: Counter[Dimension] = Counter()
    for (group, _), count in counts.items():
        groups[group] += count
    ordered = sorted(
        counts,
        key=lambda key: (
            -groups[key[0]],
            dimension_label(key[0]),
            -counts[key],
            dimension_label(key[1]),
            repr(key),
        ),
    )
    return ResultTable(
        "grupos",
        "Bolsas por grupo e tipo",
        ("Grupo da bolsa", "Tipo da bolsa", COUNT),
        tuple((dimension_label(g), dimension_label(k), counts[g, k]) for g, k in ordered),
        UNIT,
    )


def _entry_counts(
    enrollments: Collection[_Enrollment], moves: Collection[_Movement], *, expanded: bool
) -> dict[Entry, int]:
    weights = Counter(row.student for row in moves)
    categories: dict[Entry, set[UUID]] = defaultdict(set)
    for row in enrollments:
        if row.student in weights:
            qualification = row.qualification if expanded else (None, None)
            key = (*row.course, *qualification, row.values["forma_ingresso"])
            categories[key].add(row.student)
    return {
        key: sum(weights[student] for student in students) for key, students in categories.items()
    }


def _entry_table(totals: Mapping[Entry, int], *, expanded: bool) -> ResultTable:
    categories: dict[tuple[CourseKey, ...], dict[Dimension, int]] = defaultdict(dict)
    for (course_code, course, hab_code, hab, entry), count in totals.items():
        key = ((course_code, course), (hab_code, hab)) if expanded else ((course_code, course),)
        categories[key][entry] = count
    series = ordered_dimensions([entry for group in categories.values() for entry in group])
    counts = {
        key: tuple(values.get(entry, 0) for entry in series) for key, values in categories.items()
    }
    labels = {key: " · ".join(dimension_label(name) for _, name in key) for key in counts}
    repeated = Counter(labels.values())
    course_column = "Curso e habilitação" if expanded else "Curso/Programa"
    legends = Counter(dimension_label(entry) for entry in series)
    columns = tuple(
        f"{dimension_label(entry)} ({entry!r})"
        if entry is not None
        and (legends[dimension_label(entry)] > 1 or dimension_label(entry) == course_column)
        else dimension_label(entry)
        for entry in series
    )
    rows = []
    for key in sorted(counts, key=lambda k: (-sum(counts[k]), labels[k].casefold(), str(k))):
        name = labels[key]
        if repeated[name] > 1:
            name += " (" + " / ".join(dimension_label(code) for code, _ in key) + ")"
        rows.append((name, *counts[key]))
    return ResultTable(
        "ingresso",
        f"Bolsas por forma de ingresso e {course_column.lower()}",
        (course_column, *columns),
        tuple(rows),
        UNIT,
        "Cada série conta movimentos de bolsa. Uma matrícula em mais de uma categoria "
        "pode aparecer em cada uma delas.",
    )


def _matches(value: Dimension, key: str, selections: Selections) -> bool:
    return key not in selections or value in selections[key]


@dataclass(frozen=True, slots=True)
class ScholarshipTotals:
    population: int
    recipients: int
    movements: int
    bands: Mapping[int | None, int]
    groups: Mapping[tuple[Dimension, Dimension], int]
    entries: Mapping[Entry, int]


def calculate_scholarships(
    data: ScholarshipData,
    departments: tuple[str, ...],
    months: tuple[int, ...],
    selections: Selections,
    *,
    expanded: bool = False,
) -> CalculatedAnalysis:
    """Usar as dimensões acadêmicas no denominador e filtrar movimentos só no numerador."""
    if (
        not departments
        or not set(departments) <= set(data.departments)
        or not set(months) <= set(data.months)
        or not set(selections) <= ACADEMIC_FILTERS.keys() | MOVEMENT_FILTERS.keys()
    ):
        raise ScholarshipDataError("Selecione filtros disponíveis no arquivo local de bolsas.")
    coverage = months or data.months
    population = tuple(
        row
        for row in data.population
        if row.department in departments
        and all(_matches(row.values[key], key, selections) for key in ACADEMIC_FILTERS)
    )
    students = {row.student for row in population}
    movements = tuple(
        row
        for row in data.movements
        if row.student in students
        and row.month in coverage
        and _matches(row.sector, "setor", selections)
        and _matches(row.kind, "tipo", selections)
    )
    totals = ScholarshipTotals(
        len(students),
        len({row.student for row in movements}),
        len(movements),
        Counter(row.percentage for row in movements),
        Counter((row.group, row.kind) for row in movements),
        _entry_counts(population, movements, expanded=expanded),
    )
    return scholarship_result(
        data.period,
        data.fingerprint,
        data.months,
        departments,
        totals,
        expanded=expanded,
        source=LOCAL_SCHOLARSHIPS_SOURCE,
    )


def scholarship_result(
    period_code: int,
    fingerprint: str,
    months: tuple[int, ...],
    departments: tuple[str, ...],
    totals: ScholarshipTotals,
    *,
    expanded: bool,
    source: str,
) -> CalculatedAnalysis:
    count, recipients, movements = totals.population, totals.recipients, totals.movements
    coverage = bool(months)
    rate = 100 * recipients / count if count and coverage else None
    covered = bool(coverage and count)
    empty_note = (
        "Nenhuma matrícula no recorte acadêmico." if not count else "Sem competências no extrato."
    )
    status = "Calculado" if covered else "Sem dados no recorte"
    metrics = (
        Metric("Total de bolsas", movements if covered else None, UNIT, status),
        Metric("Matrículas com bolsa", recipients if covered else None, ENROLLMENTS, status),
        Metric("Total de matrículas", count, ENROLLMENTS, "Calculado"),
        Metric(
            "% de matrículas com bolsa",
            rate,
            "%",
            status,
            "Numerador e denominador em matrículas distintas.",
        ),
    )
    share = ResultTable(
        "proporcao",
        "Matrículas com bolsa no recorte",
        ("População", "Com movimento de bolsa", "Sem movimento de bolsa"),
        (("Matrículas do recorte", recipients, count - recipients),) if covered else (),
        ENROLLMENTS,
        "O denominador segue os filtros acadêmicos. Mês, setor e tipo de bolsa afetam "
        "somente o numerador.",
    )
    bands = _bands(totals.bands)
    entry = _entry_table(totals.entries, expanded=expanded)
    period = period_label(period_code)
    missing = missing_months(period_code, months)
    notes = (
        "Uma matrícula pode ter vários movimentos de bolsa. Os gráficos de quantidade "
        "contam registros.",
        "O percentual divide matrículas distintas com movimento pelas matrículas distintas "
        "do recorte acadêmico.",
        "Nível, subnível e nome de curso seguem o cadastro disponível no extrato. Ajustes "
        "por matrícula do painel exigem uma fonte compatível.",
        *(
            (
                "Sem cobertura no extrato: "
                + ", ".join(month_label(period_code, m) for m in missing)
                + ".",
            )
            if missing
            else ()
        ),
    )
    return CalculatedAnalysis(
        SCHOLARSHIPS_KIND,
        TITLE,
        status,
        ", ".join(departments),
        AnalysisFilters(period, period, period),
        source,
        fingerprint[:12],
        fingerprint,
        metrics,
        (share, bands, entry, _group_table(totals.groups)),
        (
            ChartSpec(share.key, share.title, share.columns[0], share.columns[1:], "stacked_bar"),
            ChartSpec(bands.key, bands.title, bands.columns[0], bands.columns[1:], "bar"),
            ChartSpec(entry.key, entry.title, entry.columns[0], entry.columns[1:], "stacked_bar"),
        ),
        notes,
        "Os totais distinguem os movimentos de bolsa das matrículas acadêmicas. "
        "Cada matrícula é contada uma vez na proporção."
        if covered
        else empty_note,
        "bolsas-correntes-pbip-v1",
    )
