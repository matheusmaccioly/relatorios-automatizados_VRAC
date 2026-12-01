import { platformName, reportColor } from "./branding";
import { chartPlotHeight, drawChartPlot, isHorizontalChart, type ChartPainter } from "./report-chart-plot";
import type { ReportChart } from "./report-charts";

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function reportChartSvg(chart: ReportChart, { width: minimumWidth, reportTitle }: { width?: number; reportTitle?: string } = {}) {
  const horizontal = isHorizontalChart(chart);
  const width = Math.max(minimumWidth ?? (reportTitle ? 960 : 840), horizontal ? 0 : Math.min(3000, chart.rows.length * 30 + 100));
  const margin = reportTitle ? 36 : 14;
  const plotWidth = width - margin * 2;
  const plotTop = reportTitle ? 126 : 12;
  const plotHeight = chart.rows.length ? chartPlotHeight(chart, chart.rows.length, plotWidth) + (horizontal ? 0 : 30) : 55;
  const height = plotTop + plotHeight + (reportTitle ? 26 : 6);
  const elements: string[] = [];
  const painter: ChartPainter = {
    rect(x, y, w, h, fill, radius = 0) {
      elements.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}"/>`);
    },
    line(x, y, x2, y2, stroke, thickness, pattern) {
      const dash = pattern ? ` stroke-dasharray="${pattern.join(" ")}"` : "";
      elements.push(`<path d="M${x} ${y}L${x2} ${y2}" stroke="${stroke}" stroke-width="${thickness}"${dash}/>`);
    },
    dot(x, y, radius, fill) {
      elements.push(`<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}"/>`);
    },
    text(value, x, y, w, size, { align = "left", bold = false, color = reportColor.ink } = {}) {
      const anchor = align === "center" ? "middle" : align === "right" ? "end" : "start";
      const labelX = align === "center" ? x + w / 2 : align === "right" ? x + w : x;
      let label = value;
      if (painter.measure(value, size, bold) > w) {
        const characters = Math.max(0, Math.floor(w / (size * (bold ? 0.57 : 0.54))) - 1);
        label = characters ? value.slice(0, characters).trimEnd() + "…" : "";
      }
      elements.push(`<text x="${labelX}" y="${y + size * 0.9}" text-anchor="${anchor}" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${color}">${escape(label)}</text>`);
    },
    measure(value, size, bold = false) {
      return value.length * size * (bold ? 0.57 : 0.54);
    },
  };
  if (reportTitle) {
    painter.rect(0, 0, width, height, reportColor.paper);
    painter.rect(0, 0, width, 8, reportColor.yellow);
    painter.text(reportTitle, margin, 20, plotWidth, 24, { bold: true });
    painter.text(chart.title, margin, 56, plotWidth, 17);
    painter.text(`Dados fictícios · ${platformName}`, margin, 80, plotWidth, 14);
    painter.rect(20, plotTop - 12, width - 40, plotHeight + 24, reportColor.white, 6);
  }
  drawChartPlot(painter, chart, chart.rows, { x: margin, y: plotTop, width: plotWidth, height: plotHeight });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
    <g font-family="Rethink Sans, sans-serif">${elements.join("")}</g></svg>`;
}
