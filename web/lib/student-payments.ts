import { FacultyInputError, type FilterInput } from "./faculty";
import { choose, semesterLabel, type AnalysisFilter, type AnalysisReport, type Cell } from "./student-analyses";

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
    if (byCourse.some((row) => !totals.some((total) => total.scope === row.scope && total.semester === row.semester))) {
      throw new Error("Curso sem total do departamento.");
    }
    for (const total of totals) {
      const chosen = byCourse.filter((row) => row.semester === total.semester && scopes.get(total.scope)!.includes(row.scope));
      if (JSON.stringify(chosen.map((row) => row.values).reduce(combine, blank())) !== JSON.stringify(total.values)) {
        throw new Error("Totais por curso divergentes.");
      }
    }
  }
  return result;
}

export function computePayments(source: PaymentRow[], raw: FilterInput) {
  const totals = source.filter((row) => !row.course);
  const choices = [...new Set(totals.map((row) => row.scope))].sort().map((value) => ({ value,
    label: value === "TODOS" ? "Todos os departamentos do extrato" : value }));
  const scope = choose(raw, "recorte", choices, choices.some((item) => item.value === "TODOS") ? "TODOS" : choices[0].value, false);
  const scopeTotals = totals.filter((row) => row.scope === scope);
  const localCourses = source.filter((row) => row.course && scopes.get(scope)!.includes(row.scope));
  const courses = [...new Set(localCourses.map((row) => row.course))].sort().map((value) => ({ value, label: value }));
  const course = choose(raw, "curso", courses);
  const periods = scopeTotals.map((row) => row.semester).sort().map((value) => ({ value, label: semesterLabel(value) }));
  const start = choose(raw, "inicio", periods, periods[0].value, false);
  const end = choose(raw, "fim", periods, periods.at(-1)!.value, false);
  if (start > end) throw new FacultyInputError("O semestre inicial deve vir antes do final.");
  const filters: AnalysisFilter[] = [
    { key: "recorte", label: "Centro ou departamento", choices, value: scope },
    { key: "curso", label: "Curso", choices: courses, value: course, all: true },
    { key: "inicio", label: "Semestre inicial", choices: periods, value: start },
    { key: "fim", label: "Semestre final", choices: periods, value: end },
  ];
  const toIndex = (period: string) => Number(period.slice(0, 4)) * 2 + Number(period.at(-1)) - 1;
  const axis = Array.from({ length: toIndex(end) - toIndex(start) + 1 }, (_, offset) => {
    const index = toIndex(start) + offset;
    return `${Math.floor(index / 2)}${index % 2 + 1}`;
  });
  const headers = ["Semestre", "Total de referência", "Bolsistas integrais", "Bolsistas parciais", "Pagantes integrais",
    "% integrais", "% parciais", "% pagantes"];
  const report: AnalysisReport = { id: "pagantes", title: "Pagantes × Bolsistas", metrics: [],
    notes: ["Fonte agregada. Os totais de referência são medidas próprias. Valores ausentes permanecem em branco."],
    tables: ["matriculados", "ingressantes"].map((id, i) => ({
      id, title: i ? "Ingressantes por semestre" : "Matriculados por semestre", headers,
      rows: axis.map((period): Cell[] => {
        const values = course ? localCourses.filter((row) => row.course === course && row.semester === period)
          .map((row) => row.values).reduce(combine, blank()) : scopeTotals.find((row) => row.semester === period)?.values ?? blank();
        const [total, ...groups] = values.slice(i * 4, i * 4 + 4);
        return [semesterLabel(period), total, ...groups, ...groups.map((value) => total && value !== null ? 100 * value / total : null)];
      }),
    })),
  };
  const paymentFacets = choices.map(({ value }) => ({
    scope: value,
    courses: [...new Set(source.filter((row) => row.course && scopes.get(value)!.includes(row.scope))
      .map((row) => row.course))].sort().map((course) => ({ value: course, label: course })),
    periods: totals.filter((row) => row.scope === value).map((row) => row.semester).sort()
      .map((semester) => ({ value: semester, label: semesterLabel(semester) })),
  }));
  return { filters, report, facets: { payments: paymentFacets } };
}
