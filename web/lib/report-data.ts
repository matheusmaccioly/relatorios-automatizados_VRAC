import "server-only";

import { FacultyInputError, type FilterInput } from "./faculty";
import { getFacultyComparison, getFacultyFunctions, getFacultyHistory, getFacultyOverview, getFacultyWorkload } from "./faculty-server";
import { getStudentAnalysis, isStudentAnalysis } from "./student-server";
import { chartNumber } from "./report-charts";
import type { AnalysisReport } from "./student-analyses";
import { requireDepartmentAccess } from "./vrac-access";

const facultyReports = ["panorama", "comparacao", "historico", "carga-horaria", "gratificacoes"];

function filterContext(fields: [label: string, value: string, whenEmpty?: string][]) {
  return fields.map(([label, value, whenEmpty = "Todos"]) => `${label}: ${value || whenEmpty}`).join(" · ");
}

export function facultyOverviewReport(result: Awaited<ReturnType<typeof getFacultyOverview>>): AnalysisReport {
  const { centro, departamento, quadro, situacao } = result.filters;
  return { id: "panorama", title: "Panorama docente",
    context: filterContext([["Centro", centro], ["Departamento", departamento], ["Quadro", quadro], ["Situação", situacao, "Todas"]]),
    metrics: [{ label: "Vínculos distintos", value: result.rows.length ? result.totalVinculos : null }],
    notes: [...result.notices,
      "Departamento e categoria contam linhas do cadastro com matrícula. O total e o gráfico por quadro contam matrículas funcionais distintas.",
      "O Indicador de CH do cadastro atual não está disponível nesta fonte. Veja o indicador por semestre na análise de Carga horária.",
      ...(!result.categoryAvailable && result.rows.length ? ["A fonte usada neste recorte não informa categoria funcional."] : [])],
    chartTables: [
      { id: "departamento", title: "Registros com vínculo por departamento", headers: ["Departamento", "Linhas com matrícula"], rows: result.byDepartment },
      { id: "quadro", title: "Vínculos distintos por quadro", headers: ["Quadro", "Matrículas funcionais distintas"], rows: result.byCadre },
      ...(result.categoryAvailable ? [{ id: "categoria", title: "Registros com vínculo por categoria funcional",
        headers: ["Categoria funcional", "Linhas com matrícula"], rows: result.byCategory }] : []),
    ], tables: [{ id: "composicao", title: "Composição por quadro",
      headers: ["Centro", "Departamento", "Quadro", "Vínculos"],
      rows: result.rows.map((row) => [row.centro, row.departamento, row.quadro, row.vinculos]) }] };
}

export function facultyComparisonReport(result: Awaited<ReturnType<typeof getFacultyComparison>>): AnalysisReport {
  const title = "Comparação entre grupos de quadro";
  const { centro, departamento, situacao } = result.filters;
  const scope = filterContext([["Centro", centro], ["Departamento", departamento], ["Situação", situacao, "Todas"]]);
  if (result.selectionMessage) {
    return { id: "comparacao", title, context: scope, metrics: [], notes: [result.selectionMessage], tables: [] };
  }

  function groupLabel(group: "A" | "B") {
    const cadres = result.groups[`quadro${group}`];
    if (result.groups[`categoria${group}`].length || cadres.length > 1) return `Grupo ${group}`;
    if (cadres.length === 0) return "Geral";
    return group === "A" && cadres[0] === "PROF PRINCIPAL" ? "QP" : cadres[0];
  }
  const labels = [groupLabel("A"), groupLabel("B")];
  const [labelA, labelB] = labels[0] === labels[1] ? [`${labels[0]} (A)`, `${labels[1]} (B)`] : labels;
  const share = result.direction === "A em % de B" ? `${labelA} em % de ${labelB}`
    : result.direction === "B em % de A" ? `${labelB} em % de ${labelA}` : null;
  const groupContext = filterContext([
    ["Quadros do grupo A", result.groups.quadroA.join(", ")], ["Categorias do grupo A", result.groups.categoriaA.join(", "), "Todas"],
    ["Quadros do grupo B", result.groups.quadroB.join(", ")], ["Categorias do grupo B", result.groups.categoriaB.join(", "), "Todas"],
  ]);
  const metrics = result.total ? [{ label: "Grupo A", value: result.total.a }, { label: "Grupo B", value: result.total.b },
    { label: "Em ambos", value: result.total.ambos }, ...(!result.direction ? [] : [{ label: `Participação (${result.direction})`,
      value: result.total.percent, unit: "%" }])] : [];
  return { id: "comparacao", title, context: `${scope} · ${groupContext}`,
    metrics, notes: result.table.some(({ percent }) => percent === null)
      ? ["A participação exige que um grupo esteja contido no outro e que a base seja maior que zero em cada departamento."]
      : [],
    chartTables: [
      { id: "grupos", title: "Vínculos distintos por departamento e grupo", headers: ["Departamento", labelA, labelB],
        rows: result.table.map((row) => [row.departamento, row.a, row.b]) },
      ...(share && result.table.length > 1 && result.table.some(({ percent }) => percent !== null)
        ? [{ id: "participacao", title: `${share} por departamento`, headers: ["Departamento", "Participação (%)"],
          rows: result.table.map((row) => [row.departamento, row.percent]) }] : []),
    ],
    tables: [{ id: "grupos", title: "Vínculos por departamento",
      headers: ["Departamento", "Grupo A", "Grupo B", "Em ambos", result.direction ?? "Participação (%)"],
      rows: result.table.map((row) => [row.departamento, row.a, row.b, row.ambos, row.percent]) }] };
}

export function facultyHistoryReport(result: Awaited<ReturnType<typeof getFacultyHistory>>): AnalysisReport {
  const { departamento, quadro, categoria, inicio, fim } = result.filters;
  return { id: "historico", title: "Histórico de Docentes",
    context: filterContext([["Departamento", departamento], ["Quadro", quadro], ["Categoria funcional", categoria, "Todas"],
      ["Semestre inicial", inicio], ["Semestre final", fim]]),
    metrics: [], notes: ["Cada pessoa conta uma vez no total do semestre. Os gráficos por quadro mostram presenças, que podem se sobrepor.",
    "O quadro seleciona as séries sem alterar o total. Competência observada sem pessoas elegíveis é zero; competência ausente fica sem valor.",
    ...(!result.reportCadres.length ? ["Nenhum registro atende à regra do histórico por quadro neste recorte."] : [])],
    chartTables: [
      { id: "mensal-quadro", title: "Professores ativos por quadro, semestre e mês", headers: ["Competência", ...result.reportCadres],
        rows: result.table.flatMap((term) => term.months.map((month) => [month.competencia, ...month.presences])) },
      { id: "semestral-quadro", title: "Presenças por quadro — séries sobrepostas", headers: ["Semestre", ...result.reportCadres],
        rows: result.table.map((term) => [term.period, ...term.presences]) },
    ],
    tables: [
      { id: "semestral", title: "Cobertura e pessoas por semestre", headers: ["Semestre", "Pessoas", "Meses presentes", "Meses esperados"],
        rows: result.table.map((term) => [term.period, term.total, term.present, term.expected]) },
      { id: "mensal", title: "Pessoas por competência", headers: ["Semestre", "Competência", "Pessoas"],
        rows: result.table.flatMap((term) => term.months.map((month) => [term.period, month.competencia, month.total])) },
    ] };
}

export function facultyWorkloadSummaryReport(result: Pick<Awaited<ReturnType<typeof getFacultyWorkload>>,
  "filters" | "totals" | "distributions">): AnalysisReport {
  const { centro, departamento, semestre, quadro, categoria, situacao } = result.filters;
  const { vinculos, real, semLinha, nulos, parciais } = result.totals;
  return { id: "carga-horaria", title: "Carga horária dos docentes",
    context: filterContext([["Centro no cadastro atual", centro], ["Departamento no cadastro atual", departamento],
      ["Semestre", semestre, "Sem período disponível"], ["Quadro", quadro],
      ["Categoria funcional", categoria, "Todas"], ["Situação no cadastro", situacao, "Todas"]]),
    metrics: [
      { label: "Vínculos no cadastro", value: vinculos },
      { label: "Horas Reais informadas", value: real, unit: " h" },
      { label: "Sem linha de carga", value: semLinha },
      { label: "Com horas nulas", value: nulos },
      { label: "Com horas parciais", value: parciais },
    ],
    notes: [
      ...(!semestre ? ["A amostra não contém um semestre disponível para consulta."] : []),
      ...(vinculos === 0 ? ["Nenhum vínculo do cadastro atende ao recorte."] : []),
      "O recorte usa o departamento de alocação do cadastro atual. O quadro vem da carga no semestre e, para vínculos sem linha de carga, vem do cadastro atual.",
      "Os indicadores de cobertura contam vínculos. A soma de Horas Reais usa os valores informados, incluindo zero. Horas parciais indicam que parte das linhas veio com horas nulas.",
      "Os gráficos de carga incluem vínculos com linha na fonte do semestre. Créditos e horas por disciplina do Planejamento são medidas próprias.",
    ],
    chartTables: result.distributions.map(({ title, rows }, index) => ({ id: `ch-${index}`,
      title: ["Vínculos por Indicador de CH e quadro", "Vínculos por Horas Reais e quadro",
        "Vínculos por CH Contratada e quadro"][index] ?? title,
      headers: ["Faixa", "Quadro", "Vínculos"], rows: [...rows].sort((a, b) => index === 0 ? 0 :
        (typeof a.label === "number" ? a.label : Infinity) - (typeof b.label === "number" ? b.label : Infinity))
        .map(({ label, quadro, count }) => [typeof label === "number" ? `${chartNumber.format(label)} h` : label ?? "Ausente", quadro, count]),
    })),
    tables: [] };
}

export function facultyWorkloadReport(result: Awaited<ReturnType<typeof getFacultyWorkload>>): AnalysisReport {
  const { vinculos, semLinha, nulos, parciais } = result.totals;
  return { ...facultyWorkloadSummaryReport(result), tables: [
      { id: "docentes", title: "Carga por docente", headers: ["Vínculo fictício", "Alocação", "Quadro", "Categoria", "Horas Reais", "CH Contratada", "Indicador", "Cobertura"],
        rows: result.details.map((row) => [row.id, row.departamento, row.quadro, row.category, row.real,
          row.conflict ? "Conflitante" : row.contracted, row.indicator, row.coverage]) },
      { id: "turmas", title: "Anexo de turmas por docente",
        headers: ["Vínculo fictício", "Oferta", "Disciplina", "Turma", "Nível", "Créditos", "CH na disciplina", "Vagas ocupadas"],
        rows: result.details.flatMap((row) => row.classes.length ? row.classes.map((item) =>
          [row.id, item.oferta, [item.disciplina, item.nome].filter(Boolean).join(" · "), item.turma, item.nivel,
            item.creditos, item.chNaDisciplina, item.vagasOcupadas])
          : [[row.id, null, "Sem turmas registradas", null, null, null, null, null]]) },
      { id: "cobertura", title: "Cobertura de Horas Reais", headers: ["Cobertura", "Vínculos"],
        rows: vinculos === null ? [] : [
          ["Vínculos no cadastro", vinculos],
          ["Sem linha na fonte", semLinha],
          ["Nulo na fonte", nulos],
          ["Parcial", parciais],
          ["Informado", result.details.filter((row) => row.coverage === "Informado").length],
        ] },
    ] };
}

export function facultyFunctionsReport(result: Awaited<ReturnType<typeof getFacultyFunctions>>): AnalysisReport {
  const { centro, departamento, quadro, categoria, situacao, inicio, fim } = result.filters;
  const functionOrder = new Map(result.summary[0].rows.map(({ label }, index) => [label, index]));
  const functionRows = result.byCadre.flatMap(({ quadro, functions }) =>
    functions.map(({ label, vinculos }): [string, string, number] => [label, quadro, vinculos]))
    .sort(([a], [b]) => (functionOrder.get(a) ?? functionOrder.size) - (functionOrder.get(b) ?? functionOrder.size));
  return { id: "gratificacoes", title: "Gratificações e funções",
    context: filterContext([["Centro", centro], ["Departamento", departamento], ["Quadro", quadro], ["Categoria funcional", categoria, "Todas"],
      ["Situação", situacao, "Todas"], ["Semestre inicial", inicio], ["Semestre final", fim]]),
    metrics: [{ label: "Vínculos com gratificação", value: result.totals.vinculos },
    { label: "Registros", value: result.totals.registros }, { label: "Dupla função no cadastro", value: result.totals.dupla }],
    notes: ["Atos e vigências de funções administrativas dependem de uma fonte própria."],
    chartTables: [
      { id: "funcao-quadro", title: "Vínculos com gratificação por função e quadro", headers: ["Função", "Quadro", "Vínculos"],
        rows: functionRows },
      { id: "mes-quadro", title: "Vínculos com gratificação por competência e quadro", headers: ["Competência", "Quadro", "Vínculos"],
        rows: result.byCadre.flatMap(({ quadro, months }) => months.map(({ label, vinculos }) => [label, quadro, vinculos]))
          .sort(([a], [b]) => String(a).localeCompare(String(b))) },
    ],
    tables: result.summary.map((section, index) => ({ id: `resumo-${index + 1}`, title: section.title,
      headers: ["Recorte", "Vínculos", "Registros"], rows: section.rows.map((row) => [row.label, row.vinculos, row.registros]) })) };
}

async function facultyAndConsolidated(raw: FilterInput, selected?: string): Promise<AnalysisReport[]> {
  // O relatório geral aplica apenas o departamento. Cada análise usa os seus filtros iniciais.
  const scope = selected ? raw : { departamento: raw.departamento === "" ? undefined : raw.departamento };
  if (!selected && scope.departamento && (typeof scope.departamento !== "string" || !/^[A-Z]{3}$/u.test(scope.departamento))) {
    throw new FacultyInputError("Selecione um departamento disponível.");
  }
  const scopedOverview = !selected && scope.departamento ? await getFacultyOverview(scope).catch((error: unknown) => {
    if (error instanceof FacultyInputError) throw error;
    return undefined;
  }) : undefined;
  const pending = (id: string, title: string): AnalysisReport => ({
    id, title, metrics: [], notes: ["Fonte ou recorte indisponível para esta análise."], tables: [],
    context: filterContext([["Departamento solicitado", typeof scope.departamento === "string" ? scope.departamento : ""]]),
  });
  async function optional(id: string, title: string, run: () => Promise<Omit<AnalysisReport, "id" | "title">>) {
    if (selected && selected !== id) return null;
    try {
      return { id, title, ...await run() };
    } catch (error) {
      if (selected) throw error;
      return pending(id, title);
    }
  }
  const sources = await Promise.all([
    optional("panorama", "Panorama docente", async () => facultyOverviewReport(scopedOverview ?? await getFacultyOverview(scope))),
    optional("comparacao", "Comparação entre grupos de quadro", async () => {
      const result = await getFacultyComparison(scope);
      if (selected && result.selectionMessage) throw new FacultyInputError(result.selectionMessage);
      return facultyComparisonReport(result);
    }),
    optional("historico", "Histórico de Docentes", async () => facultyHistoryReport(await getFacultyHistory(scope))),
    optional("carga-horaria", "Carga horária dos docentes", async () => facultyWorkloadReport(await getFacultyWorkload(scope))),
    optional("gratificacoes", "Gratificações e funções", async () => facultyFunctionsReport(await getFacultyFunctions(scope))),
    optional("alunos", "Análise Geral de Alunos", async () => (await getStudentAnalysis("alunos", scope)).report),
    optional("bolsas", "Análise Corrente de Bolsas", async () => (await getStudentAnalysis("bolsas", scope)).report),
    optional("pagantes", "Pagantes × Bolsistas", async () => {
      const { departments } = await requireDepartmentAccess();
      const recorte = typeof scope.departamento === "string" ? scope.departamento
        : !departments ? "TODOS" : departments.size === 1 ? [...departments][0] : "";
      const context = `Centro ou departamento solicitado: ${recorte === "TODOS" ? "Todos" : recorte}`;
      if (!process.env.VRAC_SYNTHETIC_PAYMENTS_FILE) {
        return { context, metrics: [], notes: ["Aguardando a fonte agregada fictícia para classificar Pagantes × Bolsistas."], tables: [] };
      }
      if (!recorte) return { context, metrics: [], notes: ["Escolha um departamento autorizado para incluir Pagantes × Bolsistas."], tables: [] };
      try {
        return (await getStudentAnalysis("pagantes", { recorte })).report;
      } catch (error) {
        if (!(error instanceof FacultyInputError)) throw error;
        return { context, metrics: [], notes: ["O extrato fictício de Pagantes não tem o agregado solicitado."], tables: [] };
      }
    }),
  ]);
  return sources.filter((report) => report !== null);
}

export async function getReports(id: string, raw: FilterInput): Promise<AnalysisReport[]> {
  await requireDepartmentAccess();
  if (process.env.VRAC_DATA_MODE !== "synthetic-file") throw new Error("Relatórios disponíveis no modo fictício local.");
  if (id === "completo") return facultyAndConsolidated(raw);
  if (facultyReports.includes(id)) return facultyAndConsolidated(raw, id);
  if (isStudentAnalysis(id)) return [(await getStudentAnalysis(id, raw)).report];
  throw new Error("Relatório indisponível.");
}
