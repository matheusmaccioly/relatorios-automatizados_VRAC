import { FacultyInputError, facultyFilterHref } from "../../../lib/faculty";
import { getFacultyOverview } from "../../../lib/faculty-server";
import { facultyOverviewReport } from "../../../lib/report-data";
import { ReportChartPanels } from "../report-chart-panel";
import { FacultyFilters } from "./filters";
import { FacultyReportLinks, facultyReportQuery } from "./report-links";

export const dynamic = "force-dynamic";

const dashboardPath = "/vrac/docentes";
const csvPath = "/vrac/api/docentes/csv";
const countFormatter = new Intl.NumberFormat("pt-BR");

type Overview = Awaited<ReturnType<typeof getFacultyOverview>>;
type SearchParams = Record<string, string | string[] | undefined>;

export default async function FacultyPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const rawFilters = await searchParams;
  let overview: Overview | undefined;
  let filterError = false;

  try {
    overview = await getFacultyOverview(rawFilters);
  } catch (error) {
    filterError = error instanceof FacultyInputError;
  }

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
            />
            <FacultyResults overview={overview} />
          </div>
        ) : (
          <section id="resultados" className="panel message-panel" aria-labelledby="error-title" tabIndex={-1}>
            <h2 id="error-title">
              {filterError ? "Revise os filtros" : "Não foi possível carregar a análise"}
            </h2>
            <p>
              {filterError
                ? "O endereço contém filtros indisponíveis para esta consulta."
                : "A conexão com a base fictícia está indisponível. Confira a configuração local e tente novamente."}
            </p>
            <a className="button button-primary" href={dashboardPath}>
              {filterError ? "Limpar filtros" : "Tentar novamente"}
            </a>
          </section>
        )}
      </main>
    </>
  );
}

function FacultyResults({ overview }: { overview: Overview }) {
  const { filters, rows, totalVinculos } = overview;
  const maxGroup = rows.reduce((max, row) => Math.max(max, row.vinculos), 1);
  const csvHref = facultyFilterHref(csvPath, filters);
  const report = facultyOverviewReport(overview);

  return (
    <section id="resultados" className="results" aria-labelledby="results-title" tabIndex={-1}>
      <div className="results-heading">
        <h2 id="results-title">Resultados do recorte</h2>
        <a className="back-to-filters" href="#filtros">Editar filtros</a>
        <FacultyReportLinks id="panorama" csvHref={csvHref} />
      </div>
      <div className="results-summary">
        <div className="total">
          <p>Vínculos docentes</p>
          <strong>{rows.length ? countFormatter.format(totalVinculos) : "—"}</strong>
          <span>Matrículas funcionais distintas</span>
        </div>
        <div className="applied-filters">
          <h3>Filtros aplicados</h3>
          <dl>
            <div><dt>Centro</dt><dd>{filters.centro || "Todos"}</dd></div>
            <div><dt>Departamento</dt><dd>{filters.departamento || "Todos"}</dd></div>
            <div><dt>Quadro</dt><dd>{filters.quadro || "Todos"}</dd></div>
            <div><dt>Situação</dt><dd>{filters.situacao || "Todas"}</dd></div>
          </dl>
        </div>
      </div>
      <ReportChartPanels report={report}
        query={process.env.VRAC_DATA_MODE === "synthetic-file" ? facultyReportQuery(csvHref) : undefined} />
      <section className="panel table-panel" aria-labelledby="composition-title">
        <div className="table-heading">
          <h3 id="composition-title">Composição docente</h3>
          <p>Vínculos por centro, departamento e quadro</p>
        </div>
        {rows.length === 0 ? (
          <p className="no-results">Nenhum vínculo encontrado. Altere os filtros para consultar outro recorte.</p>
        ) : (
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
                {rows.map((row) => (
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
        )}
      </section>
      {report.notes.length > 0 && (
        <section className="result-notes" aria-label="Observações sobre o recorte">
          {report.notes.map((note) => <p key={note}>{note}</p>)}
        </section>
      )}
    </section>
  );
}
