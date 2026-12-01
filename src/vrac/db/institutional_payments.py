"""Lê o extrato agregado publicado, com o acesso de Alunos da sessão."""

import re
from collections import defaultdict

from vrac.analyses.student_payments import (
    DEPARTMENTS,
    PaymentsError,
    PaymentsExtract,
    PeriodCounts,
    _combine_counts,
)
from vrac.db.institutional_students import _rpc
from vrac.demo_data import DemoDataError
from vrac.provenance import SUPABASE_PAYMENTS_SOURCE


def read_published_payments(authorized: tuple[str, ...]) -> PaymentsExtract:
    allowed = set(authorized).intersection(DEPARTMENTS)
    try:
        payload = _rpc("vrac_pagantes_bolsistas", origin="institucional_agregada")
        fingerprint, rows = payload["fingerprint"], payload["rows"]
        if not re.fullmatch(r"[0-9a-f]{64}", fingerprint) or not isinstance(rows, list):
            raise ValueError
        if len(rows) > 4096:
            raise ValueError
        courses: dict[tuple[str, str], PeriodCounts] = {}
        for row in rows:
            if not isinstance(row, list) or len(row) != 11:
                raise ValueError
            department, course, semester, *values = row
            if (
                department not in allowed
                or not isinstance(course, str)
                or not course.strip()
                or type(semester) is not int
                or not 10001 <= semester <= 99992
                or semester % 10 not in (1, 2)
                or any(
                    value is not None and (type(value) is not int or value < 0) for value in values
                )
            ):
                raise ValueError
            periods = courses.setdefault((department, course), {})
            if semester in periods:
                raise ValueError
            periods[semester] = tuple(values)
        by_department = defaultdict(list)
        for (department, _), counts in courses.items():
            by_department[department].append(counts)
        totals = {department: _combine_counts(parts) for department, parts in by_department.items()}
        return PaymentsExtract(fingerprint, totals, courses, SUPABASE_PAYMENTS_SOURCE)
    except (DemoDataError, KeyError, TypeError, ValueError):
        raise PaymentsError(
            "Pagantes x Bolsistas indisponível. Confira seu acesso de Alunos e tente novamente."
        ) from None
