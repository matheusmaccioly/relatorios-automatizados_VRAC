import type { AnalysisReport, AnalysisTable, Cell } from "./student-analyses";
import { scholarshipCharts } from "./scholarship-charts";

export const chartNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
export const chartText = (value: Cell) => typeof value === "number" ? chartNumber.format(value) : value ?? "Sem dados";
type ChartKind = "bar" | "centered-bar" | "grouped-bar" | "stacked" | "line" | "stacked-column";

export interface ReportChart {
  tableId?: string;
  title: string;
  kind: ChartKind;
  singleValue?: boolean;
  legend?: boolean;
  labels: string[];
  unit: string;
  rows: { label: string; values: (number | null)[]; reference?: number | null }[];
  colors?: string[];
  referenceLabel?: string;
  monthly?: boolean;
  category?: string;
  reverseStack?: boolean;
}

export function hasChartValues(chart: ReportChart) {
  return chart.rows.some((row) => row.values.some((cell) => cell !== null) || typeof row.reference === "number");
}

const counts = (value: Cell) => typeof value === "number" ? value : null;

function monthly(charts: ReportChart[]): ReportChart[] {
  return charts.map((chart) => {
    const monthIndex = (label: string) => Number(label.slice(0, 4)) * 12 + Number(label.slice(5)) - 1;
    const byMonth = new Map(chart.rows.map((row) => [monthIndex(row.label), row]));
    const start = Math.min(...byMonth.keys());
    const end = Math.max(...byMonth.keys());
    const rows = Array.from({ length: end - start + 1 }, (_, offset) => {
      const index = start + offset;
      const label = `${String(Math.floor(index / 12)).padStart(4, "0")}-${String(index % 12 + 1).padStart(2, "0")}`;
      return byMonth.get(index) ?? { label, values: chart.labels.map(() => null) };
    });
    return { ...chart, rows, monthly: true };
  });
}

function fromTable(table: AnalysisTable | undefined, kind: ReportChart["kind"], key: number[], values: number[],
  unit: string, title?: string, referenceColumn?: number): ReportChart[] {
  if (!table?.rows.length) return [];
  return [{ tableId: table.id, title: title ?? table.title, kind, unit, labels: values.map((index) => table.headers[index]),
    referenceLabel: referenceColumn !== undefined ? table.headers[referenceColumn] : undefined,
    rows: table.rows.map((row) => ({ label: key.map((index) => chartText(row[index])).join(" · "),
      values: values.map((index) => counts(row[index])),
      reference: referenceColumn !== undefined ? counts(row[referenceColumn]) : undefined })) }];
}

function pivot(table: AnalysisTable | undefined, title: string, kind: ReportChart["kind"], unit: string,
  category: number, series: number, amount: number, empty: number | null): ReportChart[] {
  if (!table?.rows.length) return [];
  const groups = new Map<string, Map<string, number | null>>();
  const allLabels = new Set<string>();
  for (const row of table.rows) {
    const label = chartText(row[series]);
    allLabels.add(label);
    const group = chartText(row[category]);
    const values = groups.get(group) ?? new Map<string, number | null>();
    values.set(label, counts(row[amount]));
    groups.set(group, values);
  }
  const labels = [...allLabels];
  return Array.from({ length: Math.ceil(labels.length / 6) }, (_, index) => {
    const panel = labels.slice(index * 6, index * 6 + 6);
    return { tableId: table.id, title: labels.length > 6 ? `${title} · ${index + 1}/${Math.ceil(labels.length / 6)}` : title,
      kind, unit, labels: panel, rows: [...groups].map(([label, values]) => ({ label,
        values: panel.map((key) => values.has(key) ? values.get(key)! : empty) })) };
  });
}

// Modelos de ChartSpec de academic.py, student_scholarships.py e student_payments.py.
// O relatório usa as mesmas medidas já calculadas pelas análises do Next.js.
const hasLongCategories = (chart: ReportChart) => chart.rows.length > 8 || chart.rows.some((row) => row.label.length > 14);
const adaptiveStack = (chart: ReportChart): ReportChart => hasLongCategories(chart) ? chart : { ...chart, kind: "stacked-column" };
const studentSeries = ["Quantidade Alunos Matriculados (MT e MC)", "Quantidade Bolsistas Matriculados (MT e MC)",
  "Quantidade Formados", "Quantidade Ingressantes no(s) Curso(s)"];

export function reportCharts(report: AnalysisReport): ReportChart[] {
  const table = (id: string) => report.tables.find((item) => item.id === id);
  const chartTable = (id: string) => report.chartTables?.find((item) => item.id === id);
  function cadreChart(id: string, kind: ReportChart["kind"], unit: string) {
    const input = chartTable(id);
    const columns = input?.headers.slice(1).map((_, i) => i + 1) ?? [];
    return columns.length ? fromTable(input, kind, [0], columns, unit) : [];
  }
  switch (report.id) {
    case "panorama": return [
      ...fromTable(chartTable("departamento"), "bar", [0], [1], "Linhas com matrícula"),
      ...fromTable(chartTable("quadro"), "bar", [0], [1], "Matrículas funcionais distintas"),
      ...fromTable(chartTable("categoria"), "bar", [0], [1], "Linhas com matrícula"),
      ...fromTable(chartTable("indicador"), "bar", [0], [1], "Linhas do cadastro"),
    ].map((chart) => ({ ...chart, singleValue: chart.rows.length === 1 }));
    case "comparacao": return [
      ...fromTable(chartTable("grupos"), "grouped-bar", [0], [1, 2], "Matrículas funcionais distintas"),
      ...fromTable(chartTable("participacao"), "bar", [0], [1], "%"),
    ];
    case "historico": return [
      ...monthly(fromTable(table("mensal"), "line", [1], [2], "Pessoas distintas", "Quantidade de professores ativos ao longo do tempo"))
        .map((chart) => ({ ...chart, labels: ["Total"] })),
      ...monthly(cadreChart("mensal-quadro", "stacked-column", "Presenças por quadro")).map((chart) => ({ ...chart, legend: true })),
      ...fromTable(table("semestral"), "line", [0], [1], "Pessoas distintas", "Total de pessoas distintas por semestre")
        .map((chart) => ({ ...chart, labels: ["Total"] })),
      ...cadreChart("semestral-quadro", "stacked", "Presenças por quadro").map(adaptiveStack),
    ];
    case "alunos": {
      const semester = table("semestral")?.rows.at(-1)?.[0];
      const courses = table("cursos");
      const latest = courses?.rows.filter((row) => row[1] === semester) ?? [];
      latest.sort((a, b) => Number(b[2] ?? -1) - Number(a[2] ?? -1) || chartText(a[0]).localeCompare(chartText(b[0]), "pt-BR"));
      return [
        ...fromTable(table("semestral"), "line", [0], [1, 2, 3, 4], "Matrículas acadêmicas distintas",
          "Alunos e Bolsistas Matriculados, Formados e Ingressantes por Ano e Semestre")
          .map((chart) => ({ ...chart, labels: studentSeries })),
        ...pivot(courses, "Alunos Matriculados (MT e MC) por Curso e por Ano e Semestre", "line", "Matrículas acadêmicas distintas", 1, 0, 2, null),
        ...(courses && latest.length > 1 && latest.some((row) => typeof row[2] === "number")
          ? fromTable({ ...courses, id: "matriculados-ultimo-semestre", rows: latest }, "bar", [0], [2], "Matrículas acadêmicas distintas",
            `Matriculados por curso em ${semester}`) : []),
      ];
    }
    case "bolsas": return scholarshipCharts(report).filter((chart) => chart.rows.length)
      .map((chart) => ({ ...chart, tableId: chart.id }));
    case "pagantes": return report.tables.flatMap((item) => {
      const enrollment = item.id === "matriculados";
      return fromTable(item, "stacked-column", [0], [4, 2, 3], "Matrículas distintas",
        enrollment ? "Matriculados por ano e semestre" : "Ingressantes por ano e semestre", 1)
        .map((chart) => ({ ...chart, category: "Semestre", referenceLabel: enrollment ? "Total de matriculados" : "Total de ingressantes",
          colors: ["#BF6000", "#0081AD", "#7817B1"] }));
    });
    case "gratificacoes": {
      const functions = chartTable("funcao-quadro");
      const months = chartTable("mes-quadro");
      const multiple = new Set(months?.rows.map((row) => row[1])).size > 1;
      return [
        ...(multiple ? pivot(functions, functions?.title ?? "", "stacked", "Vínculos", 0, 1, 2, 0).map(adaptiveStack)
          : fromTable(table("resumo-1"), "bar", [0], [1], "Vínculos", "Quantidade de professores com gratificação por função")),
        ...fromTable(table("resumo-2"), "bar", [0], [1], "Vínculos", "Quantidade de professores distintos com gratificação por departamento"),
        ...monthly(multiple ? pivot(months, months?.title ?? "", "line", "Vínculos", 0, 1, 2, 0)
          : fromTable(table("resumo-3"), "line", [0], [1], "Vínculos", "Quantidade de professores que receberam gratificações no período")),
      ];
    }
    case "carga-horaria": {
      const distributions = report.chartTables ?? [];
      const cadres = [...new Set(distributions.flatMap((item) => item.rows.map((row) => chartText(row[1]))))]
        .sort((a, b) => a.localeCompare(b, "pt-BR"));
      const colors = ["#0081AD", "#BF6000", "#7817B1", "#00A2AC", "#BE002D", "#000000", "#FFB52F"];
      return distributions.flatMap((item, index) => {
        if (cadres.length === 1) {
          const titles = ["Quantidade de professores por Indicador de CH", "Quantidade de professores por Horas Reais",
            "Quantidade de professores distintos por CH Contratada"];
          const sorted = index === 0 ? item : { ...item, rows: [...item.rows].sort((a, b) => Number(b[2]) - Number(a[2])) };
          return fromTable(sorted, index === 0 ? "bar" : "centered-bar", [0], [2], "Vínculos", titles[index]);
        }
        const kind = index === 0 ? "grouped-bar" : index === 1 ? "stacked" : "line";
        return pivot(item, item.title, kind, "Vínculos", 0, 1, 2, 0).map((chart) => ({
          ...chart,
          colors: chart.labels.map((label) => colors[cadres.indexOf(label) % colors.length]),
        }));
      });
    }
    default: return [];
  }
}
