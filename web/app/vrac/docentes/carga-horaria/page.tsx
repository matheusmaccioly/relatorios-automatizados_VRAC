import { paginateDetail } from "../../../../lib/detail-pagination";
import type { FilterInput } from "../../../../lib/faculty";
import { getFacultyWorkloadSummary } from "../../../../lib/faculty-server";
import { facultyWorkloadSummaryReport } from "../../../../lib/report-data";
import { FacultyReportLinks, facultyReportQuery } from "../report-links";
import { DetailPagination } from "../../detail-pagination";
import { FilterForm, FilterSelect } from "../../filter-form";
import { FilterCorrection, loadFilterPage, submittedValue } from "../../filter-page";
import { ResultHeader, ResultMetrics, ResultNav, ResultNotes, ResultNotice, ResultSection } from "../../result-reading";
import { ReportChartPanels } from "../../report-chart-panel";
import { DepartmentFilters } from "../department-filters";
import { DataTable, workloadValue } from "./data-table";
import { WorkloadClasses } from "./workload-classes";

export const dynamic = "force-dynamic";
const path = "/vrac/docentes/carga-horaria";
type Result = Awaited<ReturnType<typeof getFacultyWorkloadSummary>>;

export default async function FacultyWorkloadPage({ searchParams }: { searchParams: Promise<FilterInput> }) {
  const raw = await searchParams;
  const { data: result, error } = await loadFilterPage(getFacultyWorkloadSummary, raw);
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>Carga horária dos docentes</h1>
        <p>Consulte Horas Reais, CH Contratada e turmas por semestre, por lotação no cadastro atual.</p>
      </header>
      {result ? <WorkloadResults result={result} raw={raw} error={error} /> :
        <section id="resultados" className="panel message-panel" tabIndex={-1}>
          <h2>Análise indisponível</h2>
          <p>Configure a amostra fictícia de carga horária para abrir a análise.</p>
          <a href="">Tentar novamente</a>
        </section>}
    </main>
  );
}
function WorkloadResults({ result, raw, error }: { result: Result; raw: FilterInput; error?: string }) {
  const { filters, options, details, distributions, csvHref } = result;
  const report = facultyWorkloadSummaryReport(result);
  const query = facultyReportQuery(csvHref);
  const submitted = error ? raw : undefined;
  const workloadPage = paginateDetail(details, "docentes-carga", raw);
  const classesPage = paginateDetail(details, "turmas-carga", raw);
  const hasCharts = distributions.some(({ rows }) => rows.length > 0);
  const { semLinha, nulos, parciais } = result.totals;
  const incompleteHours = (semLinha ?? 0) + (nulos ?? 0) + (parciais ?? 0) > 0;
  const coverageMessage = !filters.semestre ? "A amostra não contém um semestre disponível para consulta."
    : !details.length ? "Nenhum vínculo do cadastro atende ao recorte."
    : incompleteHours ? "A cobertura de carga é incompleta. O total de Horas Reais soma os valores disponíveis."
    : null;
  return (
    <div className="dashboard-grid">
      <section id="filtros" className="panel filters" tabIndex={-1}>
        <h2>Filtros</h2>
        <FilterForm action={path} error={error}>
          <DepartmentFilters center={submittedValue(submitted, "centro", filters.centro)}
            department={submittedValue(submitted, "departamento", filters.departamento)}
            options={options} departmentLabel="Departamento no cadastro atual" />
          <FilterSelect label="Semestre" name="semestre" selected={submittedValue(submitted, "semestre", filters.semestre)} options={options.periods} />
          <FilterSelect label="Quadro" name="quadro" selected={submittedValue(submitted, "quadro", filters.quadro)} options={options.quadros} all="Todos" />
          <FilterSelect label="Categoria funcional" name="categoria" selected={submittedValue(submitted, "categoria", filters.categoria)}
            options={options.categories} all="Todas" />
          <FilterSelect label="Situação no cadastro" name="situacao" selected={submittedValue(submitted, "situacao", filters.situacao)}
            options={options.situacoes} all="Todas" />
        </FilterForm>
      </section>
      {error ? <FilterCorrection /> : <section id="resultados" className="results" aria-labelledby="workload-results" tabIndex={-1}>
        <ResultHeader id="workload-results" title="Horas e cobertura" filters={[
          ["Centro", filters.centro], ["Departamento no cadastro atual", filters.departamento],
          ["Semestre", filters.semestre || "Sem período disponível"],
          ["Quadro", filters.quadro], ["Categoria funcional", filters.categoria], ["Situação", filters.situacao],
        ]} actions={
          <FacultyReportLinks id="carga-horaria" csvHref={csvHref} csvLabel="Docentes (CSV)">
            <a href={`/vrac/api/relatorios/carga-horaria?${query}&formato=csv&tabela=cobertura`}
              data-report-download>Cobertura (CSV)</a>
            <a href={`${csvHref}&tabela=turmas`} data-report-download>Turmas (CSV)</a>
          </FacultyReportLinks>
        } />
        <ResultMetrics className="workload-metrics" items={report.metrics.map(({ label, value: amount, unit }) => ({
          label,
          value: amount === null ? "Sem dados" : workloadValue(amount),
          detail: unit ? "Soma na fonte de carga" : "Vínculos",
        }))} />
        {coverageMessage && <ResultNotice>{coverageMessage}</ResultNotice>}
        {details.length ? (
          <>
            <ResultNav items={[
              ...(hasCharts ? [["graficos-carga", "Gráficos"]] as const : []),
              ["tabelas-carga", "Carga por docente"],
              ["turmas-carga", "Turmas por docente"],
            ]} />
            {hasCharts && <ResultSection id="graficos-carga" label="Gráficos de carga horária">
              <ReportChartPanels report={report} query={query} categoryLabel="Faixa" />
            </ResultSection>}
            <ResultSection id="tabelas-carga" label="Tabelas de carga horária">
              <section id={workloadPage.anchor} className="panel table-panel" aria-label="Carga por docente" tabIndex={-1}>
                <div className="table-heading"><h3>Carga por docente</h3></div>
                <DataTable label="Vínculos e cobertura"
                  headers={["Vínculo fictício", "Departamento", "Quadro", "Categoria", "Horas Reais", "CH Contratada", "Indicador de CH", "Cobertura"]}
                  rows={workloadPage.rows.map((row) => [row.id, row.departamento, row.quadro, row.category, row.real,
                    row.conflict ? "Valores conflitantes" : row.contracted, row.indicator, row.coverage])}
                />
                <DetailPagination page={workloadPage} path={path} query={query} raw={raw} label="Carga por docente" />
              </section>
              {distributions.map(({ title, rows }, index) => {
                if (!rows.length) return null;
                const page = paginateDetail<(typeof rows)[number]>(rows, `distribuicao-carga-${index + 1}`, raw);
                const barMax = rows.reduce((max, row) => Math.max(max, row.count), 1);
                return (
                  <details id={page.anchor} className="panel table-panel" key={title} open={page.requested} tabIndex={-1}>
                    <summary className="table-heading">{title}</summary>
                    <DataTable label={title} headers={["Faixa", "Quadro", "Vínculos"]}
                      rows={page.rows.map((row) => [row.label, row.quadro, row.count])} barMax={barMax} />
                    <DetailPagination page={page} path={path} query={query} raw={raw} label={title} />
                  </details>
                );
              })}
            </ResultSection>
            <ResultSection id="turmas-carga" label="Detalhe das turmas">
              <section id={classesPage.anchor} className="panel table-panel" aria-labelledby="turmas-carga-titulo" tabIndex={-1}>
                <div className="table-heading">
                  <h3 id="turmas-carga-titulo">Turmas por docente</h3>
                  <a href={`${csvHref}&tabela=turmas`} data-report-download>Baixar CSV de turmas</a>
                </div>
                <noscript><p className="no-results">As disciplinas do recorte estão disponíveis no CSV de turmas.</p></noscript>
                {classesPage.rows.map(({ id, classCount }) => {
                  const params = new URLSearchParams(query);
                  params.set("vinculoId", id);
                  const href = `/vrac/api/docentes/carga-horaria/turmas?${params}`;
                  return <WorkloadClasses key={href} id={id} count={classCount} href={href} />;
                })}
                <DetailPagination page={classesPage} path={path} query={query} raw={raw} label="Turmas por docente" />
              </section>
            </ResultSection>
          </>
        ) : null}
        <ResultNotes notes={[
          ...report.notes.filter((note) => note !== coverageMessage),
          "A unidade de Horas Reais e as faixas do Indicador de CH precisam de validação institucional.",
        ]} />
      </section>}
    </div>
  );
}
