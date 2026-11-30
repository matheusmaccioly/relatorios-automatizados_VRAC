import { FacultyInputError } from "../../../../lib/faculty";
import { getFacultyComparison } from "../../../../lib/faculty-server";
import { facultyComparisonReport } from "../../../../lib/report-data";
import { FacultyReportLinks } from "../report-links";
import { DepartmentFilters } from "../department-filters";
import { FilterForm } from "../../filter-form";
import { AppliedFilters } from "../../applied-filters";
import { ReportChartPanels } from "../../report-chart-panel";

export const dynamic = "force-dynamic";
const pagePath = "/vrac/docentes/comparacao";
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 });

export default async function FacultyComparisonPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let result: Awaited<ReturnType<typeof getFacultyComparison>> | undefined;
  let errorMessage = "";
  try {
    result = await getFacultyComparison(await searchParams);
  } catch (error) {
    errorMessage = error instanceof FacultyInputError ? error.message : "A fonte fictícia está indisponível.";
  }
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>Comparação entre grupos de quadro</h1>
        <p>Compare os vínculos docentes de dois grupos no mesmo recorte.</p>
      </header>
      {result ? <Comparison result={result} /> :
        <section id="resultados" className="panel message-panel" tabIndex={-1}>
          <h2>Consulta indisponível</h2><p>{errorMessage}</p>
          <a href={pagePath}>Voltar aos filtros iniciais</a>
        </section>}
    </main>
  );
}

function Comparison({ result }: { result: Awaited<ReturnType<typeof getFacultyComparison>> }) {
  const { options, filters, groups, categories, table, total, direction, qpAvailable } = result;
  const count = (n: number | null) => n === null ? "—" : percent.format(n / 100);
  return (
    <div className="dashboard-grid">
      <section id="filtros" className="panel filters" tabIndex={-1}>
        <h2>Filtros</h2>
        <FilterForm action={pagePath}>
          <input type="hidden" name="grupos" value="1" />
          <DepartmentFilters center={filters.centro} department={filters.departamento} options={options} />
          <label>Situação<Select name="situacao" current={filters.situacao} values={options.situacoes} /></label>
          <p>Sem seleção, entram todos os quadros ou categorias disponíveis.</p>
          {(["A", "B"] as const).map((group) => (
            <fieldset className="comparison-group" key={group}>
              <legend>Grupo {group}</legend>
              <label>Quadro<select multiple name={`quadro${group}`} defaultValue={groups[`quadro${group}`]}>
                {options.quadros.map((value) => <option key={value}>{value}</option>)}
              </select></label>
              <label>Categoria funcional<select multiple name={`categoria${group}`} defaultValue={groups[`categoria${group}`]}>
                {categories.map((value) => <option key={value}>{value}</option>)}
              </select></label>
            </fieldset>
          ))}
        </FilterForm>
      </section>
      <section id="resultados" className="results" aria-label="Resultados do recorte" tabIndex={-1}>
        <div className="results-heading">
          <h2>Resultados do recorte</h2>
          <a className="back-to-filters" href="#filtros">Editar filtros</a>
          <FacultyReportLinks id="comparacao" csvHref={`/vrac/api/docentes/comparacao?${result.query}`} />
        </div>
        <AppliedFilters filters={[
          ["Centro", filters.centro], ["Departamento", filters.departamento], ["Situação", filters.situacao],
          ["Quadros do grupo A", groups.quadroA.join(", ") || "Todos"],
          ["Categorias do grupo A", groups.categoriaA.join(", ") || "Todas"],
          ["Quadros do grupo B", groups.quadroB.join(", ") || "Todos"],
          ["Categorias do grupo B", groups.categoriaB.join(", ") || "Todas"],
        ]} />
        {!qpAvailable && <p>O quadro PROF PRINCIPAL usado no grupo QP está ausente desta amostra. Selecione os quadros para comparar os grupos.</p>}
        <ReportChartPanels report={facultyComparisonReport(result)}
          query={process.env.VRAC_DATA_MODE === "synthetic-file" ? result.query : undefined} categoryLabel="Departamento" />
        <section className="panel table-panel" aria-label="Vínculos por departamento">
          {total ? (
            <>
              <div className="table-heading">
                <h3>Vínculos por departamento</h3>
                <p>Grupo A: {total.a} · Grupo B: {total.b} · Em ambos: {total.ambos}</p>
                <p>{direction ? `Participação (${direction}): ${count(total.percent)}` :
                  "A participação se aplica quando um grupo está contido no outro."}</p>
              </div>
              <div className="table-wrap" role="region" aria-label="Tabela da comparação" tabIndex={0}>
                <table>
                  <thead><tr>{["Departamento", "Grupo A", "Grupo B", "Em ambos", direction ?? "Participação"].map(
                    (label) => <th key={label} scope="col">{label}</th>,
                  )}</tr></thead>
                  <tbody>{table.map((row) => (
                    <tr key={row.departamento}><th scope="row">{row.departamento}</th>
                      <td>{row.a}</td><td>{row.b}</td><td>{row.ambos}</td><td>{count(row.percent)}</td></tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          ) : <p className="no-results">Nenhum vínculo encontrado para este recorte.</p>}
        </section>
      </section>
    </div>
  );
}

function Select({ name, current, values }: { name: string; current: string; values: string[] }) {
  return <select name={name} defaultValue={current}>
    <option value="">Todos</option>{values.map((value) => <option key={value}>{value}</option>)}
  </select>;
}
