"""Consultar somente resultados agregados de bolsas com o JWT da sessão."""

import re
from dataclasses import dataclass
from uuid import UUID

from vrac.analyses.academic import CalculatedAnalysis
from vrac.analyses.student_scholarships import (
    ACADEMIC_FILTERS,
    MOVEMENT_FILTERS,
    Dimension,
    ScholarshipDataError,
    ScholarshipTotals,
    Selections,
    missing_months,
    ordered_dimensions,
    scholarship_result,
)
from vrac.department_hierarchy import INSTITUTIONAL_CENTERS
from vrac.provenance import INSTITUTIONAL_SOURCE
from vrac.settings import DataMode
from vrac.supabase_auth import current_session

FIELDS = ACADEMIC_FILTERS.keys() | MOVEMENT_FILTERS.keys()
UNAVAILABLE = "Bolsas indisponíveis. Confira o acesso de alunos e tente novamente."


def _rpc(operation: str, params: dict | None = None) -> dict:
    try:
        session = current_session()
        if session.data_mode != DataMode.PSEUDONYMIZED:
            raise ValueError
        data = (
            session.client.rpc("vrac_bolsas_correntes", {"p_operacao": operation, **(params or {})})
            .execute()
            .data
        )
        if not isinstance(data, dict):
            raise ValueError
        return data
    except Exception:
        raise ScholarshipDataError(UNAVAILABLE) from None


def _text(value: object) -> bool:
    return value is None or isinstance(value, str)


def _counts(rows: list, width: int, *, bands: bool = False) -> dict:
    counts = {}
    if not isinstance(rows, list):
        raise ValueError
    for row in rows:
        if not isinstance(row, list) or len(row) != width + 1:
            raise ValueError
        *values, count = row
        if (
            type(count) is not int
            or count < 1
            or not (
                (values[0] is None or type(values[0]) is int) if bands else all(map(_text, values))
            )
        ):
            raise ValueError
        key = values[0] if bands else tuple(values)
        if key in counts:
            raise ValueError
        counts[key] = count
    return counts


@dataclass(frozen=True, slots=True)
class RemoteScholarships:
    batch: str
    period: int
    fingerprint: str
    departments: tuple[str, ...]
    months: tuple[int, ...]

    @property
    def missing_months(self) -> tuple[int, ...]:
        return missing_months(self.period, self.months)

    def _query(self, operation: str, departments: tuple[str, ...], **extra) -> dict:
        if not departments or not set(departments) <= set(self.departments):
            raise ScholarshipDataError(UNAVAILABLE)
        result = _rpc(
            operation,
            {
                "p_carga": self.batch,
                "p_departamentos": list(departments),
                **extra,
            },
        )
        if result.get("batch") != self.batch:
            raise ScholarshipDataError(UNAVAILABLE)
        return result

    def facets(self, departments: tuple[str, ...]) -> dict[str, tuple[Dimension, ...]]:
        result = self._query("filtros", departments)
        try:
            values = result["filters"]
            if (
                not isinstance(values, dict)
                or not values.keys() <= FIELDS
                or any(
                    not isinstance(items, list) or not all(map(_text, items))
                    for items in values.values()
                )
            ):
                raise ValueError
            return {key: ordered_dimensions(values.get(key, [])) for key in FIELDS}
        except (KeyError, ValueError, TypeError):
            raise ScholarshipDataError(UNAVAILABLE) from None

    def calculate(
        self,
        departments: tuple[str, ...],
        months: tuple[int, ...],
        selections: Selections,
        *,
        expanded: bool,
    ) -> CalculatedAnalysis:
        result = self._query(
            "calcular",
            departments,
            p_meses=list(months),
            p_filtros=dict(selections),
            p_detalhar=expanded,
        )
        try:
            population, recipients, movements = (
                result[k] for k in ("population", "recipients", "movements")
            )
            if any(type(n) is not int or n < 0 for n in (population, recipients, movements)) or (
                recipients > min(population, movements)
            ):
                raise ValueError
            bands = _counts(result["bands"], 1, bands=True)
            groups = _counts(result["groups"], 2)
            entries = _counts(result["entries"], 5)
            if sum(bands.values()) != movements or sum(groups.values()) != movements:
                raise ValueError
            if not expanded and any(key[2:4] != (None, None) for key in entries):
                raise ValueError
            return scholarship_result(
                self.period,
                self.fingerprint,
                self.months,
                departments,
                ScholarshipTotals(population, recipients, movements, bands, groups, entries),
                expanded=expanded,
                source=INSTITUTIONAL_SOURCE,
            )
        except (KeyError, ValueError, TypeError):
            raise ScholarshipDataError(UNAVAILABLE) from None


def load_remote_scholarships() -> RemoteScholarships:
    data = _rpc("opcoes")
    try:
        batch = str(UUID(data["batch"]))
        period, fingerprint = data["period"], data["fingerprint"]
        depts, months = data["departments"], data["months"]
        if (
            type(period) is not int
            or not 10001 <= period <= 99992
            or period % 10 not in (1, 2)
            or not isinstance(depts, list)
            or not depts
            or len(depts) != len(set(depts))
            or not set(depts) <= INSTITUTIONAL_CENTERS.keys()
            or not isinstance(months, list)
            or len(months) != len(set(months))
            or any(type(m) is not int or m not in missing_months(period, ()) for m in months)
            or not isinstance(fingerprint, str)
            or not re.fullmatch(r"[0-9a-f]{64}", fingerprint)
        ):
            raise ValueError
        return RemoteScholarships(batch, period, fingerprint, tuple(depts), tuple(sorted(months)))
    except (KeyError, ValueError, TypeError, AttributeError):
        raise ScholarshipDataError(UNAVAILABLE) from None
