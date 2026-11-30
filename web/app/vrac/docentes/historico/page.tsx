import { FacultyInputError, type FilterInput } from "../../../../lib/faculty";
import { getFacultyHistory } from "../../../../lib/faculty-server";
import { facultyHistoryReport } from "../../../../lib/report-data";
import { FacultyReportLinks } from "../report-links";
import { FilterForm } from "../../filter-form";
import { AppliedFilters } from "../../applied-filters";
import { ReportChartPanels } from "../../report-chart-panel";

export const dynamic = "force-dynamic";
const path = "/vrac/docentes/historico";
const number = new Intl.NumberFormat("pt-BR");
const value = (count: number | null) => count === null ? "Sem dados" : number.format(count);

export default async function HistoryPage({ searchParams }: { searchParams: Promise<FilterInput> }) {
  let history: Awaited<ReturnType<typeof getFacultyHistory>> | undefined;
  let message = "";
  try {
    history = await getFacultyHistory(await searchParams);
  } catch (error) {
    message = error instanceof FacultyInputError ? error.message : "Configure a amostra fictícia do histórico para consultar a folha.";
  }
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>Histórico de Docentes</h1>
        <p>Acompanhe docentes ativos por mês e semestre, pela lotação na folha do período.</p>
      </header>
      {history ? <HistoryResults history={history} /> :
        <section id="resultados" className="panel message-panel" tabIndex={-1}>
          <h2>Histórico indisponível</h2>
          <p>{message}</p><a href={path}>Voltar aos filtros iniciais</a>
        </section>}
    </main>
  );
}

function HistoryResults({ history }: { history: Awaited<ReturnType<typeof getFacultyHistory>> }) {
  const { filters, options, table } = history;
  const max = Math.max(1, ...table.flatMap((term) => term.months.map((month) => month.total ?? 0)));
  return (
    <div className="dashboard-grid">
      <section id="filtros" className="panel filters" tabIndex={-1}>
        <h2>Filtros</h2>
        <FilterForm action={path}>
          <Select label="Departamento" name="departamento" selected={filters.departamento} options={options.departments} all="Todos" />
          <Select label="Semestre inicial" name="inicio" selected={filters.inicio} options={options.periods} />
          <Select label="Semestre final" name="fim" selected={filters.fim} options={options.periods} />
          <Select label="Categoria funcional" name="categoria" selected={filters.categoria} options={options.categories} all="Todas" />
          <Select label="Série por quadro" name="quadro" selected={filters.quadro} options={options.cadres} all="Todos nos gráficos" />
        </FilterForm>
      </section>
      <section id="resultados" className="results" aria-labelledby="history-results" tabIndex={-1}>
        <div className="results-heading">
          <h2 id="history-results">Resultados do recorte</h2>
          <a className="back-to-filters" href="#filtros">Editar filtros</a>
          <FacultyReportLinks id="historico" csvHref={`/vrac/api/docentes/historico?${history.query}`} />
        </div>
        <AppliedFilters filters={[
          ["Departamento", filters.departamento], ["Semestre inicial", filters.inicio], ["Semestre final", filters.fim],
          ["Categoria funcional", filters.categoria], ["Série por quadro", filters.quadro || "Todos nos gráficos, quando há dados"],
        ]} />
        <p>Pessoas distintas no semestre, calculadas sobre todos os meses do período. Zero indica uma competência existente sem docentes elegíveis.</p>
        {table.some((term) => term.total === 0) && table.every((term) => !term.total) && (
          <p>Nenhum docente do recorte atende às regras do histórico: situação A, lotes 3, 4 ou 7, quadro docente e exclusão de afastamentos A4.</p>
        )}
        {filters.quadro && table.some((term) => (term.total ?? 0) > 0) && !table.some((term) => (term.quadro ?? 0) > 0) && (
          <p>O quadro selecionado não tem registros elegíveis para uma série no recorte.</p>
        )}
        <ReportChartPanels report={facultyHistoryReport(history)} query={history.query} categoryLabel="Período" />
        {table.length === 0 && <p className="no-results">A amostra não tem competências válidas.</p>}
        {table.map((term) => (
          <section key={term.period} className="panel table-panel" aria-label={`Semestre ${term.period}`}>
            <div className="table-heading">
              <h3>{term.period}</h3>
              <p>Total no semestre: {value(term.total)} · Cobertura: {term.present} de {term.expected} meses</p>
              {filters.quadro && <p>{filters.quadro}: {value(term.quadro)}</p>}
            </div>
            <div className="table-wrap" role="region" aria-label={`Competências de ${term.period}`} tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Competência</th><th scope="col">Pessoas</th>
                  {filters.quadro && <th scope="col">{filters.quadro}</th>}
                </tr></thead>
                <tbody>{term.months.map((month) => (
                  <tr key={month.competencia}>
                    <th scope="row">{month.competencia}</th>
                    <td className="table-number">{month.total !== null && (
                      <span className="bar-track" aria-hidden="true">
                        <span className="bar-fill" style={{ width: `${100 * month.total / max}%` }} />
                      </span>
                    )}<span>{value(month.total)}</span></td>
                    {filters.quadro && <td>{value(month.quadro)}</td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        ))}
      </section>
    </div>
  );
}

function Select({ label, name, selected, options, all }: {
  label: string; name: string; selected: string; options: string[]; all?: string;
}) {
  return <label>{label}<select name={name} defaultValue={selected}>
    {all && <option value="">{all}</option>}
    {options.map((item) => <option key={item}>{item}</option>)}
  </select></label>;
}
