import { notFound } from "next/navigation";
import { paginateDetail } from "../../../../lib/detail-pagination";
import type { FilterInput } from "../../../../lib/faculty";
import { getStudentAnalysis, isStudentAnalysis } from "../../../../lib/student-server";
import type { AnalysisFilter, AnalysisReport, AnalysisTable, Cell } from "../../../../lib/student-analyses";
import { scholarshipCharts } from "../../../../lib/scholarship-charts";
import { FilterForm } from "../../filter-form";
import { FilterCorrection, loadFilterPage, submittedValue } from "../../filter-page";
import { DetailPagination } from "../../detail-pagination";
import { ExportMenu } from "../../export-menu";
import { ReportChartPanel, ReportChartPanels } from "../../report-chart-panel";
import { ResultHeader, ResultMetrics, ResultNav, ResultNotes, ResultNotice, ResultSection } from "../../result-reading";
import { StudentFilterControls } from "../student-filter-controls";

export const dynamic = "force-dynamic";
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const value = (cell: Cell) => cell === null ? "Sem dados" : typeof cell === "number" ? number.format(cell) : cell;
const titles = { alunos: "Análise Geral de Alunos", bolsas: "Análise Corrente de Bolsas", pagantes: "Pagantes × Bolsistas" };

export default async function StudentPage({ params, searchParams }: {
  params: Promise<{ analise: string }>; searchParams: Promise<FilterInput>;
}) {
  const { analise } = await params;
  const id = analise === "geral" ? "alunos" : analise;
  if (!isStudentAnalysis(id)) notFound();
  const path = `/vrac/alunos/${analise}`;
  const raw = await searchParams;
  const { data: result, error } = await loadFilterPage((input) => getStudentAnalysis(id, input), raw);
  const message = id === "pagantes"
    ? "Esta análise aguarda um extrato agregado fictício com pagantes integrais, bolsistas parciais e bolsistas integrais."
    : "Configure a amostra fictícia de alunos para consultar esta análise.";
  const query = new URLSearchParams(result?.filters.map((field) => [field.key, field.value]));
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>{titles[id]}</h1>
        <p>{id === "alunos" ? "Acompanhe matrículas, bolsas e ingressos por semestre e curso."
          : id === "bolsas" ? "Acompanhe bolsas por curso, forma de ingresso e faixa percentual."
          : "Compare pagantes integrais, bolsistas parciais e bolsistas integrais."}</p>
      </header>
      {result ? (
        <div className="dashboard-grid">
          <section id="filtros" className="panel filters" tabIndex={-1}>
            <h2>Filtros</h2>
            <FilterForm action={path} error={error}>
              <StudentFilterControls fields={error ? result.filters.map((field) => ({
                ...field, value: submittedValue(raw, field.key, field.value),
              })) : result.filters} facets={result.facets} recovering={Boolean(error)} />
            </FilterForm>
          </section>
          {error ? <FilterCorrection /> : <ReportResults report={result.report} query={query.toString()}
            filters={result.filters} path={path} raw={raw} />}
        </div>
      ) : <section id="resultados" className="panel message-panel" tabIndex={-1}><h2>Análise indisponível</h2><p>{message}</p>
        <a href={path}>Voltar aos filtros iniciais</a></section>}
    </main>
  );
}

function ReportResults({ report, query, filters, path, raw }: {
  report: AnalysisReport; query: string; filters: AnalysisFilter[]; path: string; raw: FilterInput;
}) {
  const downloads = `/vrac/api/relatorios/${report.id}?${query}`;
  const isScholarship = report.id === "bolsas";
  const applied: [string, string][] = filters.map(({ label, choices, value }) =>
    [label, choices.find((choice) => choice.value === value)?.label ?? ""]);
  const semesterIndex = filters.findIndex(({ key }) => key === "semestre");
  const summary = summarizeReport(report, applied[semesterIndex]?.[1] ?? "");
  const charts = isScholarship ? scholarshipCharts(report) : [];
  const tables = isScholarship ? [] : report.tables.filter(({ rows }) => rows.length > 0);
  const showCharts = isScholarship ? charts.some(({ rows }) => rows.length > 0) : tables.length > 0;
  const destinations: [string, string][] = [];
  if (showCharts) destinations.push(["graficos", "Gráficos"]);
  if (tables.length) destinations.push(["tabelas", "Tabelas do recorte"]);

  return (
    <section id="resultados" className="results" aria-labelledby="alunos-resultados-titulo" tabIndex={-1}>
      <ResultHeader title={summary.title} id="alunos-resultados-titulo" filters={applied}
        actions={<ExportMenu>
          <a href={`${downloads}&formato=pdf`} data-report-download>Relatório (PDF)</a>
          {report.tables[0] && <a href={`${downloads}&formato=csv&tabela=${report.tables[0].id}`} data-report-download>
            Tabela principal (CSV)
          </a>}
          <a href={`${downloads}&formato=zip`} data-report-download>Pacote completo (ZIP)</a>
        </ExportMenu>} />
      <ResultMetrics items={summary.metrics} />
      {summary.notices.length > 0 && <ResultNotice>{summary.notices.join(" ")}</ResultNotice>}
      {destinations.length > 0 && <ResultNav items={destinations} />}
      {showCharts && <ResultSection id="graficos" label="Gráficos">
        {isScholarship ? (
          <div className="scholarship-charts">
            {charts.map((chart) => (
              <ReportChartPanel key={chart.id} id={chart.id} chart={chart} width={chart.kind === "stacked-column" ? undefined : 430}
                pngHref={`${downloads}&tabela=${chart.id}&formato=png`} />
            ))}
          </div>
        ) : <ReportChartPanels report={report} query={query} categoryLabel="Semestre" />}
      </ResultSection>}
      {tables.length > 0 && <ResultSection id="tabelas" label="Tabelas do recorte">
        {tables.map((table) => <StudentResultTable key={table.id} table={table} downloads={downloads}
          path={path} query={query} raw={raw} />)}
      </ResultSection>}
      <ResultNotes notes={report.notes.filter((note) => !summary.notices.includes(note))} />
    </section>
  );
}

function summarizeReport(report: AnalysisReport, scholarshipSemester: string) {
  if (report.id === "bolsas") {
    const amount = (label: string) => report.metrics.find((metric) => metric.label === label)?.value ?? null;
    const total = amount("Total de matrículas");
    const share = amount("% de matrículas com bolsa");
    const notices = report.notes.filter((note) => note.startsWith("Sem cobertura no extrato"));
    if (!scholarshipSemester) notices.unshift("Nenhum semestre está disponível na fonte.");
    else if (total === 0) notices.unshift("O recorte acadêmico não tem matrículas neste semestre.");
    return {
      title: scholarshipSemester ? `Bolsas em ${scholarshipSemester}` : "Bolsas no recorte",
      notices,
      metrics: scholarshipSemester ? [
        { label: "Total de matrículas", value: value(total), detail: "Matrículas distintas conforme os filtros acadêmicos" },
        { label: "Matrículas com bolsa", value: value(amount("Matrículas com bolsa")), detail: "Matrículas distintas com movimento de bolsa" },
        { label: "Proporção com bolsa", value: typeof share === "number" ? `${value(share)}%` : value(share), detail: "Sobre o total de matrículas do recorte" },
        { label: "Movimentos de bolsa", value: value(amount("Movimentos de bolsa")), detail: "Uma matrícula pode ter vários movimentos" },
      ] : [],
    };
  }

  const isGeneral = report.id === "alunos";
  const series = report.tables.find(({ id }) => id === (isGeneral ? "semestral" : "matriculados"));
  const latest = series?.rows.at(-1);
  const title = isGeneral ? "Situação acadêmica" : "Composição das matrículas";
  if (!latest) return { title, notices: ["Nenhum semestre está disponível no recorte."], metrics: [] };

  const [semester, ...counts] = latest;
  const notices = report.notes.filter((note) => isGeneral
    ? note.startsWith("Formados sem cobertura") || note.startsWith("Semestres sem registros")
    : note.startsWith("Há percentuais acima de 100%"));
  if (counts.slice(0, 4).every((count) => count === null)) {
    notices.unshift("Sem dados para o semestre em destaque no recorte aplicado.");
  } else if (isGeneral && counts[0] !== null && counts[1] === null) {
    notices.unshift("O semestre em destaque está sem cobertura de bolsas.");
  } else if (!isGeneral && counts[0] === null) {
    notices.unshift("O extrato está sem total de referência de matriculados neste semestre.");
  }
  const labels = isGeneral
    ? ["Matriculados", "Bolsistas", "Formados", "Ingressantes"]
    : ["Total de matriculados", "Bolsistas integrais", "Bolsistas parciais", "Pagantes integrais"];
  const details = isGeneral
    ? ["Matrículas distintas em situação MT ou MC", "Matrículas distintas com bolsa",
      "Matrículas distintas com registro de formação", "Matrículas distintas com ingresso no semestre"]
    : ["Total de referência do extrato", ...counts.slice(4).map((part) =>
      typeof part === "number" ? `${value(part)}% do total de referência` : undefined)];
  return {
    title: `${title} em ${semester}`,
    notices,
    metrics: labels.map((label, index) => ({ label, value: value(counts[index]), detail: details[index] })),
  };
}

function StudentResultTable({ table, downloads, path, query, raw }: {
  table: AnalysisTable; downloads: string; path: string; query: string; raw: FilterInput;
}) {
  const page = paginateDetail(table.rows, table.id, raw);
  const numeric = table.headers.map((_, column) => column > 0 &&
    table.rows.some((row) => typeof row[column] === "number"));
  return (
    <details className="panel table-panel" id={page.anchor} tabIndex={-1} open={page.requested || undefined}>
      <summary className="table-heading">{table.title}</summary>
      <div className="table-heading">
        <a href={`${downloads}&tabela=${table.id}&formato=csv`} data-report-download
          aria-label={`Baixar CSV de ${table.title}`}>Baixar CSV</a>
      </div>
      <div className="table-wrap" role="region" aria-label={table.title} tabIndex={0}>
        <table>
          <thead><tr>{table.headers.map((header, column) => (
            <th scope="col" className={numeric[column] ? "numeric" : undefined} key={header}>{header}</th>
          ))}</tr></thead>
          <tbody>{page.rows.map(([label, ...cells], index) => (
            <tr key={index}>
              <th scope="row">{value(label)}</th>
              {cells.map((cell, i) => <td className={numeric[i + 1] ? "numeric" : undefined}
                key={table.headers[i + 1]}>{value(cell)}</td>)}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <DetailPagination page={page} path={path} query={query} raw={raw} label={table.title} />
    </details>
  );
}
