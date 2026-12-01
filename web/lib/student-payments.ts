import { FacultyInputError, type FilterInput } from "./faculty";
import { choose, semesterLabel, semesterRange, type AnalysisFilter, type AnalysisReport, type Cell } from "./student-analyses";

const departments = ["ADM", "ECO", "EDU", "ELE", "FIL", "IND", "INF"];
const scopes = new Map(departments.map((code) => [code, [code]]));
scopes.set("CCS", ["ADM", "ECO"]);
scopes.set("CTCH", ["EDU", "FIL"]);
scopes.set("CTC", ["ELE", "IND", "INF"]);
scopes.set("TODOS", departments);
const counts = ["matriculados", "matriculados_integrais", "matriculados_parciais", "matriculados_pagantes",
  "ingressantes", "ingressantes_integrais", "ingressantes_parciais", "ingressantes_pagantes"];
type PaymentRow = { scope: string; course: string; semester: string; values: (number | null)[] };
const blank = () => Array<number | null>(8).fill(null);
const combine = (a: (number | null)[], b: (number | null)[]) =>
  a.map((value, i) => value === null && b[i] === null ? null : (value ?? 0) + (b[i] ?? 0));

export function parsePaymentExtract(text: string): PaymentRow[] {
  const lines = text.replace(/^\uFEFF/u, "").split(/\r?\n/u).filter((line) => line.length);
  const cells = (line: string) => line.split("\t").map((item) => item.replace(/^"(.*)"$/u, "$1").replaceAll('""', '"'));
  const header = cells(lines.shift() ?? "").map((field) => field.replace(/^\[(.*)\]$/u, "$1"));
  const hasCourse = header[2] === "curso";
  const expected = ["recorte", "semestre", ...(hasCourse ? ["curso"] : []), ...counts];
  if (header.join("\t") !== expected.join("\t")) throw new Error("Cabeçalho inválido.");
  const seen = new Set<string>();
  const result = lines.map((line) => {
    const [scope, period, ...rest] = cells(line);
    const course = hasCourse ? rest.shift() ?? "" : "";
    const semester = period.replace(".", "");
    const key = JSON.stringify([scope, course, semester]);
    if (!scopes.has(scope) || !/^\d{4}\.?[12]$/u.test(period) || rest.length !== 8 ||
        rest.some((value) => value !== "" && !/^\d{1,12}$/u.test(value)) || seen.has(key) ||
        (course && (!departments.includes(scope) || course !== course.trim()))) throw new Error("Linha inválida.");
    seen.add(key);
    return { scope, semester, course, values: rest.map((value) => value === "" ? null : Number(value)) };
  });
  const totals = result.filter((row) => !row.course);
  const byCourse = result.filter((row) => row.course);
  if (!totals.length) throw new Error("Totais de referência ausentes.");
  if (byCourse.length) {
    const totalsByScope = new Map<string, Map<string, PaymentRow["values"]>>();
    for (const { scope, semester, values } of totals) {
      const periods = totalsByScope.get(scope) ?? new Map<string, PaymentRow["values"]>();
      periods.set(semester, values);
      totalsByScope.set(scope, periods);
    }
    if (byCourse.some(({ scope }) => !totalsByScope.has(scope))) {
      throw new Error("Curso sem total do departamento.");
    }
    // As medidas são independentes. Concilie cada coluna dos cursos com o agregado.
    for (const [scope, expected] of totalsByScope) {
      const departmentsInScope = scopes.get(scope)!;
      const combined = new Map<string, PaymentRow["values"]>();
      for (const row of byCourse) {
        if (!departmentsInScope.includes(row.scope)) continue;
        combined.set(row.semester, combine(combined.get(row.semester) ?? blank(), row.values));
      }
      for (const semester of new Set([...expected.keys(), ...combined.keys()])) {
        const submitted = expected.get(semester) ?? blank();
        const calculated = combined.get(semester) ?? blank();
        if (submitted.some((value, index) => value !== calculated[index])) {
          throw new Error("Totais por curso divergentes.");
        }
      }
    }
  }
  return result;
}

export function preparePaymentSample(source: PaymentRow[]) {
  const totals = source.filter((row) => !row.course);
  const details = source.filter((row) => row.course);
  const choices = [...new Set(totals.map((row) => row.scope))].sort().map((value) => ({ value,
    label: value === "TODOS" ? "Todos os departamentos do extrato" : value }));
  const byScope = new Map(choices.map(({ value }) => {
    const scopeTotals = totals.filter((row) => row.scope === value);
    const localCourses = details.filter((row) => scopes.get(value)!.includes(row.scope));
    const courses = [...new Set(localCourses.map((row) => row.course))].sort().map((course) => ({ value: course, label: course }));
    const periods = scopeTotals.map((row) => row.semester).sort().map((semester) => ({ value: semester, label: semesterLabel(semester) }));
    return [value, { scopeTotals, localCourses, courses, periods }];
  }));
  const paymentFacets = [...byScope].map(([scope, { courses, periods }]) => ({ scope, courses, periods }));
  return { choices, byScope, facets: { payments: paymentFacets } };
}

export function selectPaymentScope({ choices, byScope }: ReturnType<typeof preparePaymentSample>, raw: FilterInput) {
  if (!choices.length) throw new FacultyInputError("O extrato não tem agregados para os departamentos autorizados.");
  const scope = choose(raw, "recorte", choices, choices.some((item) => item.value === "TODOS") ? "TODOS" : choices[0].value, false);
  const { scopeTotals, localCourses, courses, periods } = byScope.get(scope)!;
  const course = choose(raw, "curso", courses);
  const start = choose(raw, "inicio", periods, periods[0].value, false);
  const end = choose(raw, "fim", periods, periods.at(-1)!.value, false);
  if (start > end) throw new FacultyInputError("O semestre inicial deve vir antes do final.");
  const filters: AnalysisFilter[] = [
    { key: "recorte", label: "Centro ou departamento", choices, value: scope },
    { key: "curso", label: "Curso", choices: courses, value: course, all: true },
    { key: "inicio", label: "Semestre inicial", choices: periods, value: start },
    { key: "fim", label: "Semestre final", choices: periods, value: end },
  ];
  return { filters, course, start, end, scopeTotals, localCourses };
}

export function computePayments(source: PaymentRow[], raw: FilterInput) {
  const sample = preparePaymentSample(source);
  return computePaymentsForScope(sample, selectPaymentScope(sample, raw));
}

export function computePaymentsForScope(
  { facets }: ReturnType<typeof preparePaymentSample>,
  { filters, course, start, end, scopeTotals, localCourses }: ReturnType<typeof selectPaymentScope>,
) {
  const axis = semesterRange(start, end);
  const headers = ["Semestre", "Total de referência", "Bolsistas integrais", "Bolsistas parciais", "Pagantes integrais",
    "% integrais", "% parciais", "% pagantes"];
  const tables = ["matriculados", "ingressantes"].map((id, i) => ({
    id, title: i ? "Ingressantes por semestre" : "Matriculados por semestre", headers,
    rows: axis.map((period): Cell[] => {
      const values = course ? localCourses.filter((row) => row.course === course && row.semester === period)
        .map((row) => row.values).reduce(combine, blank()) : scopeTotals.find((row) => row.semester === period)?.values ?? blank();
      const [total, ...groups] = values.slice(i * 4, i * 4 + 4);
      return [semesterLabel(period), total, ...groups, ...groups.map((value) => total && value !== null ? 100 * value / total : null)];
    }),
  }));
  const aboveReference = tables.some((table) => table.rows.some((row) =>
    row.slice(5).some((value) => typeof value === "number" && value > 100)));
  const referenceNote = "O total de referência e as contagens dos grupos são medidas próprias do extrato.";
  const report: AnalysisReport = { id: "pagantes", title: "Pagantes × Bolsistas", metrics: [], tables,
    notes: [aboveReference ? `Há percentuais acima de 100% neste recorte. ${referenceNote}` : referenceNote,
      "Valores ausentes e percentuais com base zero ou ausente ficam em branco no CSV."],
  };
  return { filters, report, facets };
}
