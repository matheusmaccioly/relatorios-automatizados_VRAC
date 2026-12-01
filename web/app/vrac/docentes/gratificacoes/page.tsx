import { paginateDetail } from "../../../../lib/detail-pagination";
import type { FilterInput } from "../../../../lib/faculty";
import { getFacultyFunctions } from "../../../../lib/faculty-server";
import { facultyFunctionsReport } from "../../../../lib/report-data";
import { FacultyReportLinks, facultyReportQuery } from "../report-links";
import { DetailPagination } from "../../detail-pagination";
import { FilterForm, FilterSelect } from "../../filter-form";
import { FilterCorrection, loadFilterPage, submittedValue } from "../../filter-page";
import { ReportChartPanels } from "../../report-chart-panel";
import { DepartmentFilters } from "../department-filters";
import { ResultHeader, ResultMetrics, ResultNav, ResultNotes, ResultNotice, ResultSection } from "../../result-reading";

export const dynamic = "force-dynamic";
const path = "/vrac/docentes/gratificacoes";
const number = new Intl.NumberFormat("pt-BR");
const value = (count: number | null) => count === null ? "Sem dados" : number.format(count);
type Result = Awaited<ReturnType<typeof getFacultyFunctions>>;

export default async function FacultyFunctionsPage({ searchParams }: { searchParams: Promise<FilterInput> }) {
  const raw = await searchParams;
  const { data: result, error } = await loadFilterPage(getFacultyFunctions, raw);
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>Gratificações e funções</h1>
        <p>Consulte gratificações por período e a indicação de dupla função no cadastro docente.</p>
      </header>
      {result ? <FunctionsResults result={result} paginationRaw={raw} error={error} /> :
        <section id="resultados" className="panel message-panel" tabIndex={-1}>
          <h2>Análise indisponível</h2>
          <p>Configure a amostra fictícia de gratificações para abrir a análise.</p>
          <a href="">Tentar novamente</a>
        </section>}
    </main>
  );
}

function FunctionsResults({ result, paginationRaw, error }: { result: Result; paginationRaw: FilterInput; error?: string }) {
  const { filters, options, totals, summary, events, comparison, csvHref } = result;
  const query = facultyReportQuery(csvHref);
  const raw = error ? paginationRaw : undefined;
  const items: [string, string][] = [];
  if (events.length) items.push(["graficos-gratificacoes", "Gráficos"], ["tabelas-gratificacoes", "Tabelas"]);
  if (events.length || comparison.length) items.push(["vinculos-gratificacoes", "Detalhes por vínculo"]);
  return (
    <div className="dashboard-grid">
      <section id="filtros" className="panel filters" tabIndex={-1}>
        <h2>Filtros</h2>
        <FilterForm action={path} error={error}>
          <DepartmentFilters center={submittedValue(raw, "centro", filters.centro)}
            department={submittedValue(raw, "departamento", filters.departamento)}
            options={options} departmentLabel="Departamento de alocação" />
          <FilterSelect label="Quadro" name="quadro" selected={submittedValue(raw, "quadro", filters.quadro)} options={options.quadros} all="Todos" />
          <FilterSelect label="Categoria funcional" name="categoria" selected={submittedValue(raw, "categoria", filters.categoria)}
            options={options.categories} all="Todas" />
          <FilterSelect label="Situação no cadastro" name="situacao" selected={submittedValue(raw, "situacao", filters.situacao)}
            options={options.situacoes} all="Todas" />
          <FilterSelect label="Semestre inicial" name="inicio" selected={submittedValue(raw, "inicio", filters.inicio)} options={options.periods} />
          <FilterSelect label="Semestre final" name="fim" selected={submittedValue(raw, "fim", filters.fim)} options={options.periods} />
        </FilterForm>
      </section>
      {error ? <FilterCorrection /> : <section id="resultados" className="results" aria-labelledby="functions-results" tabIndex={-1}>
        <ResultHeader id="functions-results" title="Gratificações na folha e dupla função"
          filters={[
            ["Centro", filters.centro], ["Departamento de alocação", filters.departamento], ["Semestre inicial", filters.inicio],
            ["Semestre final", filters.fim], ["Quadro", filters.quadro], ["Categoria funcional", filters.categoria], ["Situação", filters.situacao],
          ]}
          actions={<FacultyReportLinks id="gratificacoes" csvHref={csvHref} csvLabel="Resumo (CSV)" />}
        />
        <ResultMetrics items={[
          { label: "Vínculos com gratificação", value: value(totals.vinculos), detail: "Cada vínculo conta uma vez no período." },
          { label: "Lançamentos de gratificação", value: value(totals.registros), detail: "Registros na folha por competência." },
          { label: "Vínculos sinalizados com dupla função", value: value(totals.dupla), detail: "Indicação no cadastro atual." },
        ]} />
        {events.length === 0 && <ResultNotice>
          {totals.registros === null ? "Nenhum vínculo do cadastro corresponde aos filtros."
            : "Nenhum lançamento de gratificação foi encontrado no período deste recorte."}
        </ResultNotice>}
        <ResultNav items={items} />
        {events.length > 0 && (
          <>
            <ResultSection id="graficos-gratificacoes" label="Gráficos de gratificações">
              <ReportChartPanels report={facultyFunctionsReport(result)} query={query} />
            </ResultSection>
            <ResultSection id="tabelas-gratificacoes" label="Tabelas de gratificações">
              <FunctionsSummary summary={summary} query={query} raw={paginationRaw} />
            </ResultSection>
          </>
        )}
        {(events.length > 0 || comparison.length > 0) && (
          <ResultSection id="vinculos-gratificacoes" label="Detalhes por vínculo">
            {events.length > 0 && <Detail title="Lançamentos por competência" href={`${csvHref}&tabela=eventos`}
              tableKey="gratificacoes-lancamentos" query={query} raw={paginationRaw}
              headers={["Competência", "Vínculo fictício", "Alocação", "Distribuição", "Quadro", "Gratificação", "Papel"]}
              rows={events}
              cells={(row) => [row.competencia, row.vinculoId, row.departamento, row.distribuicao, row.quadro, row.gratificacao, row.papel]}
            />}
            {comparison.length > 0 && <Detail title="Gratificações e dupla função por vínculo" href={`${csvHref}&tabela=comparacao`}
              tableKey="gratificacoes-vinculos" query={query} raw={paginationRaw}
              headers={["Vínculo fictício", "Alocação", "Quadro", "Dupla função no cadastro atual", "Lançamentos de gratificação"]}
              rows={comparison}
              cells={(row) => [row.vinculoId, row.departamento, row.quadro, row.dupla, row.registros]}
            />}
          </ResultSection>
        )}
        <ResultNotes label="Origem dos dados" notes={[
          "As gratificações vêm dos lançamentos por competência na folha e a indicação de dupla função vem do cadastro atual.",
          "Atos e vigências de funções administrativas dependem de uma fonte própria.",
        ]} />
      </section>}
    </div>
  );
}

function FunctionsSummary({ summary, query, raw }: { summary: Result["summary"]; query: string; raw: FilterInput }) {
  return summary.map(({ title, rows }, index) => {
    const page = paginateDetail(rows, `gratificacoes-resumo-${index + 1}`, raw);
    const max = rows.reduce((largest, row) => Math.max(largest, row.vinculos), 1);
    return (
      <section className="panel table-panel" key={title} aria-label={title} id={page.anchor} tabIndex={-1}>
        <div className="table-heading"><h3>{title}</h3></div>
        <div className="table-wrap" role="region" aria-label={title} tabIndex={0}>
          <table>
            <thead><tr><th scope="col">Recorte</th><th scope="col">Vínculos</th><th scope="col">Lançamentos</th></tr></thead>
            <tbody>{page.rows.map((row) => (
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
        <DetailPagination page={page} path={path} query={query} raw={raw} label={title} />
      </section>
    );
  });
}

function Detail<Row>({ title, href, tableKey, headers, rows, cells, query, raw }: {
  title: string; href: string; tableKey: string; headers: string[]; rows: Row[];
  cells: (row: Row) => (string | number | null)[]; query: string; raw: FilterInput;
}) {
  const page = paginateDetail(rows, tableKey, raw);
  return (
    <details className="panel table-panel" id={page.anchor} tabIndex={-1} open={page.requested || undefined}>
      <summary className="table-heading">{title}</summary>
      <div className="table-heading"><a href={href} data-report-download>Baixar CSV de {title.toLowerCase()}</a></div>
      <div className="table-wrap" role="region" aria-label={title} tabIndex={0}>
        <table>
          <thead><tr>{headers.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{page.rows.map((row, index) => (
            <tr key={index}>{cells(row).map((cell, column) => <td key={headers[column]}>{cell ?? "Não informado"}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      <DetailPagination page={page} path={path} query={query} raw={raw} label={title} />
    </details>
  );
}
