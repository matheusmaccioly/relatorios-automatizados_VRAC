import type { FilterInput } from "../../../../lib/faculty";
import { paginateDetail } from "../../../../lib/detail-pagination";
import { getFacultyComparison } from "../../../../lib/faculty-server";
import { facultyComparisonReport } from "../../../../lib/report-data";
import { FacultyReportLinks } from "../report-links";
import { DepartmentFilters } from "../department-filters";
import { DetailPagination } from "../../detail-pagination";
import { FilterForm, FilterSelect } from "../../filter-form";
import { FilterCorrection, loadFilterPage, submittedValue } from "../../filter-page";
import { ReportChartPanels } from "../../report-chart-panel";
import { ResultHeader, ResultMetrics, ResultNav, ResultNotice, ResultSection } from "../../result-reading";

export const dynamic = "force-dynamic";
const pagePath = "/vrac/docentes/comparacao";
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat("pt-BR");

export default async function FacultyComparisonPage({
  searchParams,
}: {
  searchParams: Promise<FilterInput>;
}) {
  const raw = await searchParams;
  const { data: result, error } = await loadFilterPage(getFacultyComparison, raw);
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>Comparação entre grupos de quadro</h1>
        <p>Compare os vínculos docentes de dois grupos no mesmo recorte.</p>
      </header>
      {result ? <Comparison result={result} raw={raw} error={error} /> :
        <section id="resultados" className="panel message-panel" tabIndex={-1}>
          <h2>Consulta indisponível</h2><p>A fonte fictícia está indisponível.</p>
          <a href="">Tentar novamente</a>
        </section>}
    </main>
  );
}

function Comparison({ result, raw, error }: {
  result: Awaited<ReturnType<typeof getFacultyComparison>>; raw: FilterInput; error?: string;
}) {
  const { options, filters, groups, categories, selectionMessage } = result;
  const submitted = error ? raw : undefined;
  function selected(field: keyof typeof groups) {
    const entered = submitted?.[field];
    if (entered === undefined) return submitted?.grupos === "1" ? [] : groups[field];
    return Array.isArray(entered) ? entered : [entered];
  }
  return (
    <div className="dashboard-grid">
      <section id="filtros" className="panel filters" tabIndex={-1}>
        <h2>Filtros</h2>
        <FilterForm action={pagePath} error={error}>
          <input type="hidden" name="grupos" value="1" />
          <DepartmentFilters center={submittedValue(submitted, "centro", filters.centro)}
            department={submittedValue(submitted, "departamento", filters.departamento)} options={options} />
          <FilterSelect label="Situação" name="situacao" selected={submittedValue(submitted, "situacao", filters.situacao)}
            options={options.situacoes} all="Todas" />
          <p>Sem seleção, entram todos os quadros ou categorias disponíveis.</p>
          {(["A", "B"] as const).map((group) => (
            <fieldset className="comparison-group" key={group}>
              <legend>Grupo {group}</legend>
              <ComparisonOptions label="Quadro" name={`quadro${group}`}
                options={options.quadros} selected={selected(`quadro${group}`)} />
              <ComparisonOptions label="Categoria funcional" name={`categoria${group}`}
                options={categories} selected={selected(`categoria${group}`)} />
            </fieldset>
          ))}
        </FilterForm>
      </section>
      {error ? <FilterCorrection /> : selectionMessage ? (
        <section id="resultados" className="panel message-panel" aria-labelledby="comparison-prompt" tabIndex={-1}>
          <h2 id="comparison-prompt">Escolha os grupos da comparação</h2>
          <p>{selectionMessage}</p>
          <a className="back-to-filters" href="#filtros">Editar filtros</a>
        </section>
      ) : <ComparisonResults result={result} raw={raw} />}
    </div>
  );
}

function ComparisonResults({ result, raw }: { result: Awaited<ReturnType<typeof getFacultyComparison>>; raw: FilterInput }) {
  const { filters, groups, table, total, direction } = result;
  const page = paginateDetail(table, "comparacao", raw);
  const participation = total?.percent ?? null;
  const participationDetail = participation !== null ? direction ?? undefined
    : direction ? "Base igual a zero" : "Um grupo precisa estar contido no outro";
  return (
    <section id="resultados" className="results" aria-labelledby="comparison-results-title" tabIndex={-1}>
      <ResultHeader id="comparison-results-title" title="Vínculos dos grupos"
        actions={<FacultyReportLinks id="comparacao" csvHref={`/vrac/api/docentes/comparacao?${result.query}`} />}
        filters={[
          ["Centro", filters.centro || "Todos"], ["Departamento", filters.departamento || "Todos"],
          ["Situação", filters.situacao || "Todas"],
          ["Quadros do grupo A", groups.quadroA.join(", ") || "Todos"],
          ["Categorias do grupo A", groups.categoriaA.join(", ") || "Todas"],
          ["Quadros do grupo B", groups.quadroB.join(", ") || "Todos"],
          ["Categorias do grupo B", groups.categoriaB.join(", ") || "Todas"],
        ]} />
      {total ? (
        <>
          <ResultMetrics items={[
            { label: "Grupo A", value: integer.format(total.a), detail: "Vínculos distintos" },
            { label: "Grupo B", value: integer.format(total.b), detail: "Vínculos distintos" },
            { label: "Em ambos", value: integer.format(total.ambos), detail: "Vínculos distintos" },
            { label: "Participação", value: participation === null ? "Indisponível" : percent.format(participation / 100),
              detail: participationDetail },
          ]} />
          <ResultNav items={[["graficos", "Gráficos"], [page.anchor, "Tabela por departamento"]]} />
          <ResultSection id="graficos" label="Gráficos da comparação">
            <ReportChartPanels report={facultyComparisonReport(result)}
              query={process.env.VRAC_DATA_MODE === "synthetic-file" ? result.query : undefined} categoryLabel="Departamento" />
          </ResultSection>
          <ResultSection id={page.anchor} label="Tabela por departamento">
            <div className="panel table-panel">
              <div className="table-heading">
                <h3 id="comparison-table-title">Vínculos por departamento</h3>
                {direction && table.some(({ percent }) => percent === null) && (
                  <p>O traço indica departamentos em que a participação não se aplica ou a base é zero.</p>
                )}
              </div>
              <div className="table-wrap" role="region" aria-labelledby="comparison-table-title" tabIndex={0}>
                <table>
                  <thead><tr>{["Departamento", "Grupo A", "Grupo B", "Em ambos", direction ?? "Participação"].map(
                    (label, index) => <th key={label} scope="col" className={index ? "numeric" : undefined}>{label}</th>,
                  )}</tr></thead>
                  <tbody>{page.rows.map((row) => (
                    <tr key={row.departamento}>
                      <th scope="row">{row.departamento}</th>
                      <td className="numeric">{integer.format(row.a)}</td>
                      <td className="numeric">{integer.format(row.b)}</td>
                      <td className="numeric">{integer.format(row.ambos)}</td>
                      <td className="numeric">{row.percent === null ? "—" : percent.format(row.percent / 100)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <DetailPagination page={page} path={pagePath} query={result.query} raw={raw} label="Tabela por departamento" />
            </div>
          </ResultSection>
        </>
      ) : <ResultNotice>Nenhum vínculo encontrado no recorte.</ResultNotice>}
    </section>
  );
}

function ComparisonOptions({ label, name, options, selected }: {
  label: string; name: string; options: string[]; selected: string[];
}) {
  return (
    <fieldset className="comparison-options">
      <legend>{label}</legend>
      {options.map((value) => (
        <label key={value}><input type="checkbox" name={name} value={value} defaultChecked={selected.includes(value)} />{value}</label>
      ))}
      {options.length === 0 && <p>Sem opções na amostra.</p>}
    </fieldset>
  );
}
