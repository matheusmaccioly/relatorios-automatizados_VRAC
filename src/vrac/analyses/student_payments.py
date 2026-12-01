"""Séries de Pagantes x Bolsistas exportadas já agregadas pelo modelo de alunos."""

import csv
import hashlib
import io
import re
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path

from vrac.analyses.academic import (
    PAYMENTS_KIND,
    AnalysisFilters,
    CalculatedAnalysis,
    ChartSpec,
    ResultTable,
    period_code,
)
from vrac.db.institutional_students import period_label, periods
from vrac.provenance import LOCAL_PAYMENTS_SOURCE

TITLE = "Análise de Pagantes x Bolsistas"
LEVEL_SCOPE = "Sem Mestrado e Doutorado"
DEPARTMENTS = ("ADM", "ECO", "EDU", "ELE", "FIL", "IND", "INF")
SCOPES = {code: (code,) for code in DEPARTMENTS} | {
    "CCS": ("ADM", "ECO"),
    "CTCH": ("EDU", "FIL"),
    "CTC": ("ELE", "IND", "INF"),
    "TODOS": DEPARTMENTS,
}
INDICATORS = ("matriculados", "ingressantes")
CLASSES = ("", "_integrais", "_parciais", "_pagantes")
FIELDS = ("recorte", "semestre", *(name + cls for name in INDICATORS for cls in CLASSES))
UNIT = "matrículas distintas"
COURSE_FIELDS = (*FIELDS[:2], "curso", *FIELDS[2:])
SCOPE_BY_DEPARTMENTS = {frozenset(members): scope for scope, members in SCOPES.items()}
SERIES_COLORS = ("yellow_dark", "blue", "purple")
EMPTY_COUNTS = (None,) * 8
PeriodCounts = dict[int, tuple[int | None, ...]]
NOTES = (
    "Os recortes por curso são conferidos com as contagens distintas calculadas no modelo "
    "por departamento, centro e no recorte geral.",
    "No painel, a classificação considera o maior total mensal de bolsa do semestre. "
    "Integral corresponde a 100% ou mais. Parcial corresponde a mais de 0% e menos de 100%.",
    "O total de ingressantes usa a medida Ingressantes no Curso do painel. "
    "Os totais de referência são medidas próprias, independentes das três categorias.",
    "Os valores em branco na origem permanecem ausentes, inclusive nas exportações.",
)


class PaymentsError(ValueError):
    """Fonte ou filtro indisponível, sem detalhes do arquivo local."""


@dataclass(frozen=True, slots=True)
class PaymentsExtract:
    fingerprint: str
    rows: dict[str, PeriodCounts]
    course_rows: dict[tuple[str, str], PeriodCounts] = field(default_factory=dict)
    source: str = LOCAL_PAYMENTS_SOURCE

    def departments_for(self, authorized: tuple[str, ...]) -> tuple[str, ...]:
        allowed = set(authorized)
        covered = {
            department
            for scope in self.rows
            if set(SCOPES[scope]) <= allowed
            for department in SCOPES[scope]
        }
        return tuple(department for department in DEPARTMENTS if department in covered)

    def courses_for(self, departments: tuple[str, ...]) -> tuple[str, ...]:
        return tuple(sorted({course for code, course in self.course_rows if code in departments}))

    def counts_for(
        self, departments: tuple[str, ...], courses: tuple[str, ...] = ()
    ) -> PeriodCounts:
        scope = SCOPE_BY_DEPARTMENTS.get(frozenset(departments))
        if not courses and scope is not None and scope in self.rows:
            return self.rows[scope]
        if not self.course_rows:
            raise PaymentsError(
                "Este extrato cobre departamentos individuais, centros completos e o recorte geral."
            )
        if not set(courses) <= set(self.courses_for(departments)):
            raise PaymentsError("Selecione cursos disponíveis nos departamentos escolhidos.")
        return _combine_counts(
            rows
            for (code, course), rows in self.course_rows.items()
            if code in departments and (not courses or course in courses)
        )


def _combine_counts(parts: Iterable[PeriodCounts]) -> PeriodCounts:
    combined: PeriodCounts = {}
    for part in parts:
        for period, values in part.items():
            previous = combined.get(period, EMPTY_COUNTS)
            combined[period] = tuple(
                (a or 0) + (b or 0) if a is not None or b is not None else None
                for a, b in zip(previous, values, strict=True)
            )
    return combined


def _check_course_counts(
    totals: dict[str, PeriodCounts], by_course: dict[tuple[str, str], PeriodCounts]
) -> None:
    """Só compõe filtros múltiplos quando os recortes conciliam com as medidas do modelo."""
    if any(code not in DEPARTMENTS or code not in totals for code, _ in by_course):
        raise ValueError
    for scope, expected in totals.items():
        combined = _combine_counts(
            rows for (code, _), rows in by_course.items() if code in SCOPES[scope]
        )
        if any(
            expected.get(period, EMPTY_COUNTS) != combined.get(period, EMPTY_COUNTS)
            for period in expected.keys() | combined.keys()
        ):
            raise PaymentsError("Os totais por curso não conferem com os totais do modelo.")


def read_payments(path: Path) -> PaymentsExtract:
    """Lê os totais legados e o extrato por curso com as contagens de conferência."""
    totals: dict[str, PeriodCounts] = {}
    by_course: dict[tuple[str, str], PeriodCounts] = {}
    try:
        if path.suffix.casefold() != ".tsv":
            raise ValueError
        with path.open("rb") as stream:
            raw = stream.read(262145)
        if not raw or len(raw) > 262144 or b"\x00" in raw:
            raise ValueError
        reader = csv.reader(io.StringIO(raw.decode("utf-8-sig")), delimiter="\t", strict=True)
        header = tuple(item.removeprefix("[").removesuffix("]") for item in next(reader))
        if header not in (FIELDS, COURSE_FIELDS):
            raise ValueError
        for row in reader:
            if len(row) != len(header):
                raise ValueError
            scope, semester, *values = row
            course = values.pop(0) if header == COURSE_FIELDS else ""
            if (
                scope not in SCOPES
                or (course and not course.strip())
                or any(value and not re.fullmatch(r"[0-9]{1,12}", value) for value in values)
            ):
                raise ValueError
            period = period_code(semester)
            rows = (
                by_course.setdefault((scope, course), {})
                if course
                else totals.setdefault(scope, {})
            )
            if period in rows:
                raise ValueError
            rows[period] = tuple(int(v) if v else None for v in values)
        if not totals:
            raise ValueError
        if by_course:
            _check_course_counts(totals, by_course)
    except PaymentsError:
        raise
    except (OSError, ValueError, StopIteration, csv.Error):
        raise PaymentsError(
            "O extrato agregado de Pagantes x Bolsistas está indisponível ou inválido."
        ) from None
    return PaymentsExtract(hashlib.sha256(raw).hexdigest(), totals, by_course)


def calculate_payments(
    extract: PaymentsExtract,
    authorized: tuple[str, ...],
    departments: tuple[str, ...],
    start: int,
    end: int,
    *,
    courses: tuple[str, ...] = (),
) -> CalculatedAnalysis:
    if not departments or not set(departments) <= set(extract.departments_for(authorized)):
        raise PaymentsError("Selecione um recorte agregado disponível para o seu acesso.")
    coverage = extract.counts_for(departments)
    if not coverage or not min(coverage) <= start <= end <= max(coverage):
        raise PaymentsError("Selecione semestres dentro da cobertura do recorte.")
    rows = extract.counts_for(departments, courses) if courses else coverage
    axis = periods(start, end)
    tables = []
    charts = []
    for offset, category in enumerate(INDICATORS):
        label = category.capitalize()
        series = (
            f"Total de {category}",
            "Bolsistas integrais",
            "Bolsistas parciais",
            "Pagantes integrais",
        )
        metrics = (*series, "% Bolsistas integrais", "% Bolsistas parciais", "% Pagantes integrais")
        display_rows = []
        for period in axis:
            total, *groups = rows.get(period, EMPTY_COUNTS)[offset * 4 : offset * 4 + 4]
            shares = tuple(
                100 * value / total if total and value is not None else None for value in groups
            )
            display_rows.append((period_label(period), total, *groups, *shares))
        title = f"{label} por ano e semestre"
        tables.append(
            ResultTable(category, title, ("Semestre", *metrics), tuple(display_rows), UNIT)
        )
        charts.append(
            ChartSpec(
                category,
                title,
                "Semestre",
                (series[3], series[1], series[2]),
                kind="stacked_column",
                color_tokens=SERIES_COLORS,
                total_column=series[0],
            )
        )
    first, last = period_label(start), period_label(end)
    calculated = any(
        value is not None for table in tables for row in table.rows for value in row[1:5]
    )
    return CalculatedAnalysis(
        PAYMENTS_KIND,
        TITLE,
        "Calculado" if calculated else "Sem eventos no recorte",
        ", ".join(departments),
        AnalysisFilters(first, last, last, courses=courses),
        extract.source,
        extract.fingerprint[:12],
        extract.fingerprint,
        (),
        tuple(tables),
        tuple(charts),
        NOTES,
        "Cada barra empilha pagantes integrais, bolsistas integrais e bolsistas parciais. "
        "O total de referência aparece nos detalhes do gráfico e na tabela.",
        "pagantes-bolsistas-pbip-v2",
    )
