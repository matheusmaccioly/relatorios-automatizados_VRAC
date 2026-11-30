import { FacultyInputError, type FilterInput } from "../../../../lib/faculty";
import { getFacultyFunctions } from "../../../../lib/faculty-server";
import { facultyFunctionsReport } from "../../../../lib/report-data";
import { FacultyReportLinks, facultyReportQuery } from "../report-links";
import { FilterForm } from "../../filter-form";
import { AppliedFilters } from "../../applied-filters";
import { ReportChartPanels } from "../../report-chart-panel";
import { DepartmentFilters } from "../department-filters";

export const dynamic = "force-dynamic";
const path = "/vrac/docentes/gratificacoes";
const number = new Intl.NumberFormat("pt-BR");
const value = (count: number | null) => count === null ? "Sem dados" : number.format(count);
type Result = Awaited<ReturnType<typeof getFacultyFunctions>>;

export default async function FacultyFunctionsPage({ searchParams }: { searchParams: Promise<FilterInput> }) {
  let result: Result | undefined;
  let message = "";
  try {
    result = await getFacultyFunctions(await searchParams);
  } catch (error) {
    message = error instanceof FacultyInputError ? error.message : "Configure a amostra fictícia de gratificações para abrir a análise.";
  }
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>Gratificações e funções</h1>
        <p>Consulte gratificações por período e a indicação de dupla função no cadastro docente.</p>
      </header>
      {result ? <FunctionsResults result={result} /> :
        <section id="resultados" className="panel message-panel" tabIndex={-1}>
          <h2>Análise indisponível</h2><p>{message}</p><a href={path}>Voltar aos filtros iniciais</a>
        </section>}
    </main>
  );
}

function FunctionsResults({ result }: { result: Result }) {
  const { filters, options, totals, summary, events, comparison, csvHref } = result;
  return (
    <div className="dashboard-grid">
      <section id="filtros" className="panel filters" tabIndex={-1}>
        <h2>Filtros</h2>
        <FilterForm action={path}>
          <DepartmentFilters center={filters.centro} department={filters.departamento}
            options={options} departmentLabel="Departamento de alocação" />
          <Select label="Quadro" name="quadro" selected={filters.quadro} options={options.quadros} all="Todos" />
          <Select label="Categoria funcional" name="categoria" selected={filters.categoria} options={options.categories} all="Todas" />
          <Select label="Situação no cadastro" name="situacao" selected={filters.situacao} options={options.situacoes} all="Todas" />
          <Select label="Semestre inicial" name="inicio" selected={filters.inicio} options={options.periods} />
          <Select label="Semestre final" name="fim" selected={filters.fim} options={options.periods} />
        </FilterForm>
      </section>
      <section id="resultados" className="results" aria-labelledby="functions-results" tabIndex={-1}>
        <div className="results-heading">
          <h2 id="functions-results">Resultados do recorte</h2>
          <a className="back-to-filters" href="#filtros">Editar filtros</a>
          <FacultyReportLinks id="gratificacoes" csvHref={csvHref} csvLabel="CSV do resumo" />
        </div>
        <AppliedFilters filters={[
          ["Centro", filters.centro], ["Departamento", filters.departamento], ["Semestre inicial", filters.inicio],
          ["Semestre final", filters.fim], ["Quadro", filters.quadro], ["Categoria funcional", filters.categoria], ["Situação", filters.situacao],
        ]} />
        <div className="analysis-metrics">
          <p>Vínculos distintos com gratificação: <strong>{value(totals.vinculos)}</strong></p>
          <p>Registros de gratificação: <strong>{value(totals.registros)}</strong></p>
          <p>Vínculos com dupla função no cadastro atual: <strong>{value(totals.dupla)}</strong></p>
        </div>
        <p>Gratificações registradas na folha são separadas das vigências de funções administrativas. A amostra só permite apurar os registros da folha e a indicação de dupla função no cadastro.</p>
        <ReportChartPanels report={facultyFunctionsReport(result)} query={facultyReportQuery(csvHref)} />
        {events.length ? summary.map(({ title, rows }) => {
          const max = Math.max(1, ...rows.map((row) => row.vinculos));
          return (
            <section className="panel table-panel" key={title} aria-label={title}>
              <div className="table-heading"><h3>{title}</h3></div>
              <div className="table-wrap" role="region" aria-label={title} tabIndex={0}>
                <table>
                  <thead><tr><th scope="col">Recorte</th><th scope="col">Vínculos</th><th scope="col">Registros</th></tr></thead>
                  <tbody>{rows.map((row) => (
                    <tr key={row.label}><th scope="row">{row.label}</th>
                      <td className="table-number">
                        <span className="bar-track" aria-hidden="true">
                          <span className="bar-fill" style={{ width: `${100 * row.vinculos / max}%` }} />
                        </span><span>{value(row.vinculos)}</span>
                      </td>
                      <td>{value(row.registros)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </section>
          );
        }) : <p className="no-results">Nenhuma gratificação encontrada para este recorte.</p>}
        {events.length > 0 && <Detail title="Registros de gratificação" href={`${csvHref}&tabela=eventos`}
          headers={["Competência", "Vínculo fictício", "Alocação", "Distribuição", "Quadro", "Gratificação", "Papel"]}
          rows={events.map((row) => [row.competencia, row.vinculoId, row.departamento, row.distribuicao, row.quadro, row.gratificacao, row.papel])}
        />}
        {comparison.length > 0 && <Detail title="Gratificações e dupla função por vínculo" href={`${csvHref}&tabela=comparacao`}
          headers={["Vínculo fictício", "Alocação", "Quadro", "Dupla função no cadastro", "Registros de gratificação"]}
          rows={comparison.map((row) => [row.vinculoId, row.departamento, row.quadro, row.dupla, row.registros])}
        />}
      </section>
    </div>
  );
}

function Detail({ title, href, headers, rows }: {
  title: string; href: string; headers: string[]; rows: (string | number | null)[][];
}) {
  return (
    <details className="panel table-panel">
      <summary className="table-heading">{title}</summary>
      <div className="table-heading"><a href={href}>Baixar CSV de {title.toLowerCase()}</a></div>
      <div className="table-wrap" role="region" aria-label={title} tabIndex={0}>
        <table>
          <thead><tr>{headers.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => (
            <tr key={index}>{row.map((cell, column) => <td key={headers[column]}>{cell ?? "Não informado"}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
    </details>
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
