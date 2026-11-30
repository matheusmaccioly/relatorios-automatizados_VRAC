import type { AnalysisFilter } from "./student-analyses";

type Values = Record<string, string>;
type Choice = AnalysisFilter["choices"][number];
const academicKeys = ["centro", "departamento", "curso", "habilitacao"] as const;
const movementKeys = ["competencia", "setor", "tipo"] as const;

export interface StudentFacets {
  academic?: Record<typeof academicKeys[number], string>[];
  movements?: (Record<typeof movementKeys[number], string> & { semestre: string })[];
  payments?: { scope: string; courses: Choice[]; periods: Choice[] }[];
}

export function choicesFor(field: AnalysisFilter, values: Values, facets: StudentFacets): Choice[] {
  const payment = facets.payments?.find((item) => item.scope === values.recorte);
  if (payment) {
    if (field.key === "curso") return payment.courses;
    if (field.key === "inicio" || field.key === "fim") return payment.periods;
  }
  const academic = academicKeys.find((key) => key === field.key);
  if (academic && facets.academic) {
    const parents = academicKeys.slice(0, academicKeys.indexOf(academic));
    const available = new Set(facets.academic.filter((row) => parents.every((key) =>
      !values[key] || values[key] === "padrao" || values[key] === row[key])).map((row) => row[academic]));
    return field.choices.filter((choice) => choice.value === "padrao" || available.has(choice.value));
  }
  const movement = movementKeys.find((key) => key === field.key);
  if (movement && facets.movements) {
    const parents = movementKeys.slice(0, movementKeys.indexOf(movement));
    return [...new Set(facets.movements.filter((row) => row.semestre === values.semestre &&
      parents.every((key) => !values[key] || values[key] === row[key])).map((row) => row[movement]))]
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .map((value) => ({ value, label: value }));
  }
  return field.choices;
}

export function reconcileStudentFilters(fields: AnalysisFilter[], facets: StudentFacets, values: Values) {
  const next = { ...values };
  const reset = [];
  // A ordem do formulário vai dos filtros que definem o recorte aos dependentes.
  for (const field of fields) {
    if (!next[field.key] || choicesFor(field, next, facets).some(({ value }) => value === next[field.key])) continue;
    const remaining = choicesFor(field, next, facets);
    next[field.key] = field.all ? "" :
      (field.key === "fim" ? remaining.at(-1)?.value : remaining[0]?.value) ?? "";
    reset.push(field.label);
  }
  return { values: next, reset };
}
