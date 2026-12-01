import type { FilterInput } from "../../../../lib/faculty";
import { getFacultyHistory } from "../../../../lib/faculty-server";
import { facultyHistoryReport } from "../../../../lib/report-data";
import { FacultyReportLinks } from "../report-links";
import { FilterForm, FilterSelect } from "../../filter-form";
import { FilterCorrection, loadFilterPage, submittedValue } from "../../filter-page";
import { ReportChartPanels } from "../../report-chart-panel";
import { ResultHeader, ResultMetrics, ResultNav, ResultNotes, ResultNotice, ResultSection } from "../../result-reading";

export const dynamic = "force-dynamic";
const path = "/vrac/docentes/historico";
const number = new Intl.NumberFormat("pt-BR");
const value = (count: number | null) => count === null ? "Sem dados" : number.format(count);

export default async function HistoryPage({ searchParams }: { searchParams: Promise<FilterInput> }) {
  const raw = await searchParams;
  const { data: history, error } = await loadFilterPage(getFacultyHistory, raw);
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>Histórico de Docentes</h1>
        <p>Acompanhe docentes ativos por mês e semestre, pela lotação na folha do período.</p>
      </header>
      {history ? <HistoryResults history={history} raw={error ? raw : undefined} error={error} /> :
        <section id="resultados" className="panel message-panel" tabIndex={-1}>
          <h2>Histórico indisponível</h2>
          <p>Configure a amostra fictícia do histórico para consultar a folha.</p><a href="">Tentar novamente</a>
        </section>}
    </main>
  );
}

function HistoryResults({ history, raw, error }: {
  history: Awaited<ReturnType<typeof getFacultyHistory>>; raw?: FilterInput; error?: string;
}) {
  const { filters, options, table } = history;
  const latest = table.at(-1);
  const notices = [
    table.some((term) => term.total === 0) && table.every((term) => !term.total)
      ? "Nos meses com folha, nenhum docente atende aos critérios de elegibilidade do recorte." : "",
    latest && latest.present < latest.expected
      ? latest.present === 0
        ? `O semestre ${latest.period} está sem dados de folha no recorte.`
        : `O total de ${latest.period} considera somente os meses com folha.`
      : "",
    filters.quadro && table.some((term) => (term.total ?? 0) > 0) && !table.some((term) => (term.quadro ?? 0) > 0)
      ? "Nenhum docente elegível foi registrado para o quadro selecionado." : "",
  ].filter(Boolean);
  return (
    <div className="dashboard-grid">
      <section id="filtros" className="panel filters" tabIndex={-1}>
        <h2>Filtros</h2>
        <FilterForm action={path} error={error}>
          <FilterSelect label="Departamento da folha" name="departamento" selected={submittedValue(raw, "departamento", filters.departamento)}
            options={options.departments} all="Todos" />
          <FilterSelect label="Semestre inicial" name="inicio" selected={submittedValue(raw, "inicio", filters.inicio)} options={options.periods} />
          <FilterSelect label="Semestre final" name="fim" selected={submittedValue(raw, "fim", filters.fim)} options={options.periods} />
          <FilterSelect label="Categoria funcional" name="categoria" selected={submittedValue(raw, "categoria", filters.categoria)}
            options={options.categories} all="Todas" />
          <FilterSelect label="Série por quadro" name="quadro" selected={submittedValue(raw, "quadro", filters.quadro)}
            options={options.cadres} all="Todos nos gráficos" />
        </FilterForm>
      </section>
      {error ? <FilterCorrection /> : <section id="resultados" className="results" aria-labelledby="history-results" tabIndex={-1}>
        <ResultHeader id="history-results" title="Docentes ativos e cobertura da folha"
          filters={[
            ["Departamento da folha", filters.departamento], ["Semestre inicial", filters.inicio], ["Semestre final", filters.fim],
            ["Categoria funcional", filters.categoria], ["Série por quadro", filters.quadro],
          ]}
          actions={<FacultyReportLinks id="historico" csvHref={`/vrac/api/docentes/historico?${history.query}`} />}
        />
        {latest ? (
          <>
            <ResultMetrics items={[
              { label: "Pessoas distintas", value: value(latest.total), detail: `Último semestre do recorte · ${latest.period}` },
              { label: "Meses com folha", value: `${latest.present} de ${latest.expected}`, detail: `Cobertura de ${latest.period}` },
              ...(filters.quadro ? [{ label: "Pessoas no quadro selecionado", value: value(latest.quadro), detail: filters.quadro }] : []),
            ]} />
            {notices.length > 0 && <ResultNotice>{notices.join(" ")}</ResultNotice>}
            <ResultNav items={[["graficos-historico", "Gráficos"], ["competencias-historico", "Competências por semestre"]]} />
            <ResultSection id="graficos-historico" label="Gráficos do histórico">
              <ReportChartPanels report={facultyHistoryReport(history)} query={history.query} categoryLabel="Período" />
            </ResultSection>
            <ResultSection id="competencias-historico" label="Competências por semestre">
              <HistoryTerms table={table} cadre={filters.quadro} latestPeriod={latest.period} />
            </ResultSection>
            <ResultNotes label="Critérios do histórico" notes={[
              "Cada pessoa conta uma vez no semestre. A série por quadro usa as pessoas elegíveis naquele quadro.",
              "Zero indica mês com folha e sem pessoas elegíveis. Sem dados indica mês sem folha no recorte.",
              "A elegibilidade considera situação A, lotes 3, 4 ou 7, quadro docente e exclui afastamentos A4.",
            ]} />
          </>
        ) : <ResultNotice>A amostra não tem competências válidas.</ResultNotice>}
      </section>}
    </div>
  );
}

function HistoryTerms({ table, cadre, latestPeriod }: {
  table: Awaited<ReturnType<typeof getFacultyHistory>>["table"]; cadre: string; latestPeriod: string;
}) {
  const max = Math.max(1, ...table.flatMap((term) => term.months.map((month) => month.total ?? 0)));
  return table.map((term) => (
    <details key={term.period} className="panel table-panel" open={term.period === latestPeriod}>
      <summary className="table-heading">
        <strong>{term.period}</strong> · {term.total === null ? value(term.total) : `${value(term.total)} pessoas distintas`}
        {" · "}{term.present} de {term.expected} meses com folha
      </summary>
      {cadre && <p className="table-heading">{cadre} no semestre: {value(term.quadro)}</p>}
      <div className="table-wrap" role="region" aria-label={`Competências de ${term.period}`} tabIndex={0}>
        <table>
          <thead><tr><th scope="col">Competência</th><th scope="col">Pessoas distintas</th>
            {cadre && <th scope="col">{cadre}</th>}
          </tr></thead>
          <tbody>{term.months.map((month) => (
            <tr key={month.competencia}>
              <th scope="row">{month.competencia}</th>
              <td className="table-number">{month.total !== null && (
                <span className="bar-track" aria-hidden="true">
                  <span className="bar-fill" style={{ width: `${100 * month.total / max}%` }} />
                </span>
              )}<span>{value(month.total)}</span></td>
              {cadre && <td>{value(month.quadro)}</td>}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </details>
  ));
}
