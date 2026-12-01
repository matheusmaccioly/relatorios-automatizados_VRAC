import { chartText, hasChartValues, reportCharts, type ReportChart } from "../../lib/report-charts";
import { reportChartSvg } from "../../lib/report-chart-svg";
import type { AnalysisReport } from "../../lib/student-analyses";

export function ReportChartPanels({ report, query, categoryLabel }: {
  report: AnalysisReport;
  query?: string;
  categoryLabel?: string;
}) {
  const charts = reportCharts(report);
  if (!charts.length) return null;
  return (
    <div className="report-chart-list">
      {charts.map((chart, index) => {
        const params = new URLSearchParams(query);
        params.set("formato", "png");
        params.set("grafico", String(index));
        return <ReportChartPanel key={index} id={`grafico-${index}`} chart={chart} categoryLabel={categoryLabel}
          pngHref={query === undefined ? undefined : `/vrac/api/relatorios/${report.id}?${params}`} />;
      })}
    </div>
  );
}

export function ReportChartPanel({ id, chart, pngHref, width, categoryLabel }: {
  id: string;
  chart: ReportChart;
  pngHref?: string;
  width?: number;
  categoryLabel?: string;
}) {
  const chartTitleId = `title-${id}`;
  const hasValues = hasChartValues(chart);
  return (
    <section className="panel table-panel report-chart" aria-labelledby={chartTitleId} data-chart-kind={chart.kind}>
      <header className="table-heading">
        <div><h3 id={chartTitleId}>{chart.title}</h3><p>Unidade: {chart.unit}</p></div>
        {pngHref && <a href={pngHref} data-report-download className="button button-secondary"
          aria-label={`Baixar gráfico (PNG) de ${chart.title}`}>Baixar PNG</a>}
      </header>
      {hasValues && chart.singleValue ? <p className="report-chart-value">
        <strong>{chartText(chart.rows[0].values[0])}</strong> {chart.rows[0].label}
      </p> : hasValues ? (
        <div className="report-chart-plot" role="region" aria-label={`Gráfico de ${chart.title}`} tabIndex={0}>
          <div role="img" aria-label={`${chart.title}. Unidade: ${chart.unit}. Os valores estão na tabela do gráfico.`}
            dangerouslySetInnerHTML={{ __html: reportChartSvg(chart, { width }) }} />
        </div>
      ) : <p className="no-results">Nenhum registro disponível no recorte.</p>}
      {chart.rows.length > 0 && <details className="report-chart-table">
        <summary className="table-heading">Ver tabela do gráfico</summary>
        <div className="table-wrap" role="region" aria-label={`Tabela de ${chart.title}`} tabIndex={0}>
          <table><thead><tr>
            <th scope="col">{chart.category ?? categoryLabel ?? (chart.monthly ? "Competência" : "Categoria")}</th>
            {chart.labels.map((label, index) => <th scope="col" className="numeric" key={index}>{label}</th>)}
            {chart.referenceLabel && <th scope="col" className="numeric">{chart.referenceLabel}</th>}
          </tr></thead><tbody>{chart.rows.map((row, index) => <tr key={index}>
            <th scope="row">{row.label}</th>
            {row.values.map((cell, index) => <td className="numeric" key={index}>{chartText(cell)}</td>)}
            {chart.referenceLabel && <td className="numeric">{chartText(row.reference ?? null)}</td>}
          </tr>)}</tbody></table>
        </div>
      </details>}
    </section>
  );
}
