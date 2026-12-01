import type { AnalysisReport, Cell } from "./student-analyses";
import { chartSeries } from "./branding";

export const scholarshipIndicators = [
  ["Movimentos de bolsa", "Movimentos de bolsa", "Registros de bolsa no recorte."],
  ["Matrículas com bolsa", "Matrículas com bolsa", "Matrículas distintas com movimento de bolsa."],
  ["Total de matrículas", "Total de matrículas", "Matrículas distintas que atendem aos filtros acadêmicos."],
  ["% de matrículas com bolsa", "% de matrículas com bolsa", "Percentual de matrículas do recorte com movimento de bolsa."],
] as const;
const entryNames = ["ENEM", "ENEM/PROUNI", "Exame Internacional", "Transferencia Externa", "Vestibular"];
const key = (name: string) => name.trim().normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
const collator = new Intl.Collator("pt-BR");
const count = (value: Cell) => typeof value === "number" ? value : null;
const entryTitle = (entry: string | null) => entry === null ? "Não informado (nulo)" :
  entryNames.find((name) => key(name) === key(entry)) ?? (entry ? entry.trim() || "Texto com espaços" : "Em branco (texto vazio)");
const courseTitle = (course: string) => course.replace(/^\S+ · /u, "");

function frequencies(values: Iterable<string>) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

export interface ScholarshipChart {
  id: string;
  title: string;
  unit: string;
  category: string;
  kind: "stacked-column" | "stacked" | "bar";
  labels: string[];
  colors: string[];
  rows: { label: string; values: (number | null)[] }[];
  legend?: boolean;
  reverseStack?: boolean;
}

export function scholarshipCharts(report: AnalysisReport): ScholarshipChart[] {
  const table = (id: string) => report.tables.find((item) => item.id === id)?.rows ?? [];
  const courses = new Map<string, Map<string | null, number>>();
  const entries = new Map<string | null, string>();
  for (const [course, entry, , , movements] of table("academico")) {
    if (typeof movements !== "number" || movements <= 0) continue;
    const entryKey = typeof entry === "string" ? entry : null;
    entries.set(entryKey, entryTitle(entryKey));
    const courseKey = String(course);
    const counts = courses.get(courseKey) ?? new Map<string | null, number>();
    courses.set(courseKey, counts);
    counts.set(entryKey, (counts.get(entryKey) ?? 0) + movements);
  }
  const ids = [...entries.keys()].sort((a, b) => Number(a === null) - Number(b === null) ||
    collator.compare(entries.get(a)!, entries.get(b)!) || collator.compare(a ?? "", b ?? ""));
  const legendNames = frequencies(entries.values());
  const preferredColors = ids.map((id) => id !== null && legendNames.get(entries.get(id)!) === 1
    ? entryNames.findIndex((name) => key(name) === key(id)) : -1);
  const used = new Set(preferredColors.filter((index) => index >= 0));
  const available = chartSeries.filter((_, index) => !used.has(index));
  const courseNames = frequencies([...courses.keys()].map(courseTitle));
  const entryRows = [...courses].map(([course, counts]) => {
    const name = courseTitle(course);
    const values = ids.map((id) => counts.get(id) ?? 0);
    return { name, label: courseNames.get(name) === 1 ? name : course, values, total: values.reduce((sum, amount) => sum + amount, 0) };
  }).sort((a, b) => b.total - a.total || collator.compare(a.name, b.name) || collator.compare(a.label, b.label))
    .map(({ label, values }) => ({ label, values }));
  return [
    { id: "academico", title: "Bolsas por forma de ingresso e curso/programa", unit: "registros de bolsa",
      category: "Curso/Programa", kind: "stacked-column", legend: true, reverseStack: true, labels: ids.map((id) => {
        const label = entries.get(id)!;
        return legendNames.get(label) === 1 ? label : `${label} (${JSON.stringify(id)})`;
      }), colors: preferredColors.map((preferred, index) => preferred >= 0 ? chartSeries[preferred]
        : (available.shift() ?? chartSeries[index % chartSeries.length])), rows: entryRows },
    { id: "proporcao", title: "Matrículas com bolsa no recorte", unit: "matrículas distintas", category: "Recorte",
      kind: "stacked", labels: ["Com movimento de bolsa", "Sem movimento de bolsa"], colors: chartSeries.slice(0, 2),
      rows: table("proporcao").map((row) => ({ label: "Matrículas do recorte", values: [count(row[1]), count(row[2])] })) },
    { id: "percentual", title: "Bolsas por faixa percentual", unit: "registros de bolsa", category: "Faixa percentual",
      kind: "bar", labels: ["Bolsas"], colors: chartSeries.slice(0, 1),
      rows: table("percentual").filter((row) => typeof row[1] === "number" && row[1] > 0)
        .map(([label, amount]) => ({ label: String(label).replace(" a ", " – "), values: [count(amount)] })) },
  ];
}
