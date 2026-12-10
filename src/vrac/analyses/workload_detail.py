"""Detalhe por professor e turma a partir do resultado de Carga horária."""

from collections import Counter, defaultdict
from dataclasses import dataclass
from typing import NamedTuple

from vrac.analyses.academic import ResultTable, Scalar
from vrac.analyses.faculty_overview import NOT_INFORMED

DISCIPLINE_COLUMNS = (
    "Disciplina",
    "Turma",
    "Nível",
    "Créditos",
    "CH Real na disciplina",
    "Vagas ocupadas",
)
TEACHER_COLUMNS = (
    "Nome de exibição",
    "Categoria Funcional",
    "Indicador de CH",
    "Horas Reais",
    "CH Contratada",
    "Cobertura",
)
NO_DISCIPLINES = "Sem disciplinas registradas para este professor no recorte."


def workload_value(value: Scalar) -> str:
    if value is None or value == "":
        return "Ausente"
    return f"{value:g}".replace(".", ",") if isinstance(value, float) else str(value)


class DisciplineDetail(NamedTuple):
    discipline: Scalar
    classroom: Scalar
    level: Scalar
    credits: Scalar
    real_hours: Scalar
    vacancies: Scalar

    @property
    def label_with_classroom(self) -> str:
        label = workload_value(self.discipline)
        if self.classroom and self.classroom != "(sem turma)":
            return f"{label} · Turma {self.classroom}"
        return label


@dataclass(frozen=True, slots=True)
class WorkloadDetail:
    registration: Scalar
    name: str
    department: str
    cadre: str
    category: Scalar
    indicator: Scalar
    real_hours: Scalar
    contracted_hours: Scalar
    coverage: Scalar
    disciplines: tuple[DisciplineDetail, ...]


def workload_details(
    workload: ResultTable, allocations: ResultTable | None
) -> list[WorkloadDetail]:
    """Reúne as turmas pelo vínculo. O nome de exibição serve apenas para apresentação."""
    by_teacher: dict[Scalar, list[DisciplineDetail]] = defaultdict(list)
    if allocations is not None:
        fields = (
            "Disciplina",
            "Nome Disciplina",
            "Turma",
            "Nível",
            "Créditos",
            "CH na Disciplina",
            "Vagas OC",
        )
        indices = [allocations.columns.index(field) for field in fields]
        for row in allocations.rows:
            code, name, classroom, level, credits, hours, occupied = (row[i] for i in indices)
            discipline = " · ".join(str(value) for value in (code, name) if value)
            by_teacher[row[0]].append(
                DisciplineDetail(discipline or None, classroom, level, credits, hours, occupied)
            )

    aliases = Counter((row[1], row[2]) for row in workload.rows)
    details = []
    for index, row in enumerate(workload.rows, 1):
        link, alias, department, cadre, category, indicator, hours, contracted, coverage = row
        label = str(alias) if alias else "Professor"
        if not alias or aliases[(alias, department)] > 1:
            label += f" ({index})"
        details.append(
            WorkloadDetail(
                link,
                label,
                str(department),
                str(cadre or NOT_INFORMED),
                category,
                indicator,
                hours,
                contracted,
                coverage,
                tuple(by_teacher.get(link, ())),
            )
        )
    return details
