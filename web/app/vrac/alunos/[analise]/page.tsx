import { notFound } from "next/navigation";
import { FacultyInputError, type FilterInput } from "../../../../lib/faculty";
import { getStudentAnalysis, isStudentAnalysis } from "../../../../lib/student-server";
import type { AnalysisReport, Cell } from "../../../../lib/student-analyses";
import { scholarshipCharts, scholarshipIndicators } from "../../../../lib/scholarship-charts";
import { FilterForm } from "../../filter-form";
import { AppliedFilters } from "../../applied-filters";
import { ReportChartPanel, ReportChartPanels } from "../../report-chart-panel";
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
  let result: Awaited<ReturnType<typeof getStudentAnalysis>> | undefined;
  let message = "";
  try {
    result = await getStudentAnalysis(id, await searchParams);
  } catch (error) {
    message = error instanceof FacultyInputError ? error.message :
      id === "pagantes"
        ? "Esta análise aguarda um extrato agregado fictício com pagantes integrais, bolsistas parciais e bolsistas integrais."
        : "Configure a amostra fictícia de alunos para consultar esta análise.";
  }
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
            <FilterForm action={path}>
              <StudentFilterControls fields={result.filters} facets={result.facets} />
            </FilterForm>
          </section>
          <ReportResults report={result.report} query={query.toString()}
            filters={result.filters.map(({ label, choices, value }) =>
              [label, choices.find((choice) => choice.value === value)?.label ?? ""])} />
        </div>
      ) : <section id="resultados" className="panel message-panel" tabIndex={-1}><h2>Análise indisponível</h2><p>{message}</p>
        <a href={path}>Voltar aos filtros iniciais</a></section>}
    </main>
  );
}

function ReportResults({ report, query, filters }: { report: AnalysisReport; query: string; filters: [string, string][] }) {
  const downloads = `/vrac/api/relatorios/${report.id}?${query}`;
  const isScholarship = report.id === "bolsas";
  return (
    <section id="resultados" className="results" aria-label="Resultados do recorte" tabIndex={-1}>
      <div className="results-heading">
        <h2>Resultados do recorte</h2>
        <a className="back-to-filters" href="#filtros">Editar filtros</a>
        <div className="export-actions">
          <a href={`${downloads}&formato=pdf`} className="button button-secondary">Baixar PDF</a>
          <a href={`${downloads}&formato=zip`} className="button button-secondary">Baixar ZIP</a>
        </div>
      </div>
      <AppliedFilters filters={filters} />
      {isScholarship ? <ScholarshipResults report={report} downloads={downloads} /> : <>
      {report.metrics.length > 0 && <div className="analysis-metrics">
        {report.metrics.map((metric) => <p key={metric.label}>{metric.label}: <strong>{value(metric.value)}</strong></p>)}
      </div>}
      {report.notes.length > 0 && <section className="result-notes" aria-label="Observações sobre o recorte">
        {report.notes.map((note) => <p key={note}>{note}</p>)}
      </section>}
      <ReportChartPanels report={report} query={query} categoryLabel="Semestre" />
      {report.tables.map((table) => (
        <section key={table.id} className="panel table-panel" aria-labelledby={`title-${table.id}`}>
          <div className="table-heading"><h3 id={`title-${table.id}`}>{table.title}</h3>
            <div className="area-links">
              <a href={`${downloads}&tabela=${table.id}&formato=csv`} aria-label={`Baixar CSV de ${table.title}`}>CSV</a>
            </div>
          </div>
          {table.rows.length ? <div className="table-wrap" role="region" aria-label={table.title} tabIndex={0}><table>
            <thead><tr>{table.headers.map((header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
            <tbody>{table.rows.map((row, index) => <tr key={index}>
              {row.map((cell, i) => <td key={table.headers[i]}>{value(cell)}</td>)}</tr>)}</tbody>
          </table></div> : <p className="no-results">Nenhum registro disponível no recorte.</p>}
        </section>
      ))}
      </>}
    </section>
  );
}

function ScholarshipResults({ report, downloads }: { report: AnalysisReport; downloads: string }) {
  return <>
    <dl className="analysis-metrics">
      {scholarshipIndicators.map(([name, label, description]) => {
        const amount = report.metrics.find((metric) => metric.label === name)?.value ?? null;
        return <div key={name}>
          <dt>{label}</dt>
          <dd title={description}>{value(amount)}{typeof amount === "number" && name.startsWith("%") ? "%" : ""}</dd>
        </div>;
      })}
    </dl>
    <div className="scholarship-charts">
      {scholarshipCharts(report).map((chart) => (
        <ReportChartPanel key={chart.id} id={chart.id} chart={chart} width={chart.kind === "stacked-column" ? undefined : 430}
          pngHref={`${downloads}&tabela=${chart.id}&formato=png`} />
      ))}
    </div>
    {report.notes.length > 0 && <section className="result-notes" aria-label="Observações sobre o recorte">
      {report.notes.map((note) => <p key={note}>{note}</p>)}
    </section>}
  </>;
}
