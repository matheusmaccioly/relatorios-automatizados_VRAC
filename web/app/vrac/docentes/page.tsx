import { facultyFilterHref, type FilterInput } from "../../../lib/faculty";
import { paginateDetail } from "../../../lib/detail-pagination";
import { getFacultyOverview } from "../../../lib/faculty-server";
import { facultyOverviewReport } from "../../../lib/report-data";
import { DetailPagination } from "../detail-pagination";
import { ReportChartPanels } from "../report-chart-panel";
import { ResultHeader, ResultMetrics, ResultNav, ResultNotes, ResultNotice, ResultSection } from "../result-reading";
import { FacultyFilters } from "./filters";
import { FacultyReportLinks, facultyReportQuery } from "./report-links";
import { FilterCorrection, loadFilterPage } from "../filter-page";

export const dynamic = "force-dynamic";

const dashboardPath = "/vrac/docentes";
const csvPath = "/vrac/api/docentes/csv";
const countFormatter = new Intl.NumberFormat("pt-BR");

type Overview = Awaited<ReturnType<typeof getFacultyOverview>>;

export default async function FacultyPage({ searchParams }: { searchParams: Promise<FilterInput> }) {
  const rawFilters = await searchParams;
  const { data: overview, error } = await loadFilterPage(getFacultyOverview, rawFilters);

  return (
    <>
      <main id="conteudo" className="container dashboard" tabIndex={-1}>
        <div className="data-notice">
          <span className="notice-icon" aria-hidden="true">i</span>
          <p><strong>Dados fictícios.</strong> Ambiente de demonstração com a base de teste da DSI.</p>
        </div>
        <header className="page-heading">
          <h1>Panorama docente</h1>
          <p>Consulte a composição do corpo docente por centro, departamento e quadro.</p>
        </header>
        {overview ? (
          <div className="dashboard-grid">
            <FacultyFilters
              key={facultyFilterHref(dashboardPath, overview.filters)}
              action={dashboardPath}
              filters={overview.filters}
              options={overview.options}
              raw={error ? rawFilters : undefined}
              error={error}
            />
            {error ? <FilterCorrection /> : <FacultyResults overview={overview} raw={rawFilters} />}
          </div>
        ) : (
          <section id="resultados" className="panel message-panel" aria-labelledby="error-title" tabIndex={-1}>
            <h2 id="error-title">Não foi possível carregar a análise</h2>
            <p>A conexão com a base fictícia está indisponível. Confira a configuração local e tente novamente.</p>
            <a className="button button-primary" href="">Tentar novamente</a>
          </section>
        )}
      </main>
    </>
  );
}

function FacultyResults({ overview, raw }: { overview: Overview; raw: FilterInput }) {
  const { filters, rows, totalVinculos, notices } = overview;
  const maxGroup = rows.reduce((max, row) => Math.max(max, row.vinculos), 1);
  const csvHref = facultyFilterHref(csvPath, filters);
  const query = facultyReportQuery(csvHref);
  const page = paginateDetail(rows, "composicao", raw);
  const report = facultyOverviewReport(overview);

  return (
    <section id="resultados" className="results" aria-labelledby="results-title" tabIndex={-1}>
      <ResultHeader id="results-title" title="Composição do cadastro"
        filters={[
          ["Centro", filters.centro || "Todos"], ["Departamento", filters.departamento || "Todos"],
          ["Quadro", filters.quadro || "Todos"], ["Situação", filters.situacao || "Todas"],
        ]}
        actions={<FacultyReportLinks id="panorama" csvHref={csvHref} />} />
      {rows.length > 0 ? <ResultMetrics items={[{
        label: "Vínculos docentes", value: countFormatter.format(totalVinculos), detail: "Matrículas funcionais distintas",
      }]} /> : <ResultNotice>Nenhum vínculo encontrado. Altere os filtros para consultar outro recorte.</ResultNotice>}
      {notices.map((notice) => <ResultNotice key={notice}>{notice}</ResultNotice>)}
      {rows.length > 0 && (
        <>
          <ResultNav items={[["graficos", "Gráficos"], [page.anchor, "Tabela de composição"]]} />
          <ResultSection id="graficos" label="Gráficos de composição">
            <ReportChartPanels report={report}
              query={process.env.VRAC_DATA_MODE === "synthetic-file" ? query : undefined} />
          </ResultSection>
          <ResultSection id={page.anchor} label="Tabela de composição">
            <div className="panel table-panel">
              <div className="table-heading"><h3 id="composition-title">Vínculos por centro, departamento e quadro</h3></div>
              <div className="table-wrap" role="region" aria-labelledby="composition-title" tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Centro</th>
                      <th scope="col">Departamento</th>
                      <th scope="col">Quadro</th>
                      <th scope="col" className="numeric">Vínculos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.rows.map((row) => (
                      <tr key={JSON.stringify([row.centro, row.departamento, row.quadro])}>
                        <td>{row.centro}</td>
                        <td>{row.departamento}</td>
                        <td>{row.quadro}</td>
                        <td className="numeric table-number">
                          <span className="bar-track" aria-hidden="true">
                            <span className="bar-fill" style={{ width: `${(row.vinculos / maxGroup) * 100}%` }} />
                          </span>
                          <span>{countFormatter.format(row.vinculos)}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <DetailPagination page={page} path={dashboardPath} query={query} raw={raw} label="Tabela de composição" />
            </div>
          </ResultSection>
        </>
      )}
      <ResultNotes notes={report.notes.filter((note) => !notices.includes(note))} />
    </section>
  );
}
