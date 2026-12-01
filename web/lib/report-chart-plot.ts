import { chartSeries, reportColor } from "./branding";
import { facultySemester } from "./faculty-history";
import { chartText, hasChartValues, type ReportChart } from "./report-charts";

type Align = "left" | "center" | "right";
type TextStyle = { align?: Align; bold?: boolean; color?: string };
type Box = { x: number; y: number; width: number; height: number };
type ChartRows = ReportChart["rows"];
type LinePattern = readonly [dash: number, gap: number];

export interface ChartPainter {
  rect(x: number, y: number, width: number, height: number, fill: string, radius?: number): void;
  line(x: number, y: number, x2: number, y2: number, stroke: string, width: number, pattern?: LinePattern): void;
  dot(x: number, y: number, radius: number, fill: string): void;
  text(value: string, x: number, y: number, width: number, size: number, style?: TextStyle): void;
  measure(value: string, size: number, bold?: boolean): number;
}

export const chartRowHeight = (chart: ReportChart) => chart.kind === "grouped-bar" ? 14 * chart.labels.length + 10 : 23;
export const isHorizontalChart = (chart: ReportChart) => ["bar", "centered-bar", "grouped-bar", "stacked"].includes(chart.kind);
const isStacked = (chart: ReportChart) => chart.kind === "stacked" || chart.kind === "stacked-column";
const verticalFooter = (chart: ReportChart) => chart.referenceLabel && chart.category ? 69
  : chart.monthly || chart.referenceLabel || chart.category ? 53 : 42;
const legendColumns = (width: number) => width >= 670 ? 3 : 2;
const hasLegend = (chart: ReportChart) => chart.legend ?? chart.labels.length > 1;
const legendHeight = (chart: ReportChart, width: number) =>
  hasLegend(chart) ? 17 * Math.ceil(chart.labels.length / legendColumns(width)) : 0;
const months = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const linePatterns: readonly (LinePattern | undefined)[] = [undefined, [6, 3], [2, 3], [8, 2], [3, 4], [1, 2]];

export function chartPlotHeight(chart: ReportChart, rows: number, width: number) {
  return legendHeight(chart, width) + (isHorizontalChart(chart) ? 57 + chartRowHeight(chart) * rows : 142 + verticalFooter(chart));
}

function scaleFor(chart: ReportChart) {
  let largest = 0;
  for (const { values } of chart.rows) {
    const peak = isStacked(chart) ? values.reduce<number>((sum, value) => sum + (value ?? 0), 0)
      : Math.max(...values.map((value) => value ?? 0));
    largest = Math.max(peak, largest);
  }
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(largest / 4, 1)));
  const step = Math.ceil(largest / 4 / magnitude) * magnitude || 1;
  const ticks = isHorizontalChart(chart) && largest > 0 && largest < 4 && chart.unit !== "%" ? Math.ceil(largest) : 4;
  return { step, ticks, end: step * ticks };
}

export function drawChartPlot(painter: ChartPainter, chart: ReportChart, rows: ChartRows, box: Box) {
  if (!rows.length || !hasChartValues({ ...chart, rows })) {
    painter.text("Nenhum registro disponível no recorte.", box.x, box.y + 12, box.width, 11);
    return;
  }
  const colors = chart.colors ?? chartSeries;
  const palette = (index: number) => colors[index % colors.length];
  const seriesPattern = (index: number) => linePatterns[index % linePatterns.length];
  const quantity = (value: number) => chartText(value) + (chart.unit === "%" ? "%" : "");
  const gridLine = (x: number, y: number, x2: number, y2: number) => painter.line(x, y, x2, y2, reportColor.line, 0.6);
  const segmentInk = (fill: string) => fill === reportColor.yellow || fill === reportColor.gold || fill === reportColor.turquoise
    ? reportColor.ink : reportColor.white;
  const columns = legendColumns(box.width);
  const columnWidth = box.width / columns;
  for (const [index, label] of (hasLegend(chart) ? chart.labels : []).entries()) {
    const x = box.x + (index % columns) * columnWidth;
    const y = box.y + 2 + 17 * Math.floor(index / columns);
    const fill = palette(index);
    if (chart.kind === "line") {
      painter.line(x, y + 4, x + 15, y + 4, fill, 1.5, seriesPattern(index));
      if (!seriesPattern(index)) painter.dot(x + 7.5, y + 4, 2, fill);
    } else {
      painter.rect(x + 2, y, 9, 9, fill, 1);
    }
    const hasData = chart.rows.some((row) => typeof row.values[index] === "number");
    painter.text(hasData ? label : `${label} · sem dados`, x + 19, y - 2, columnWidth - 27, 10);
  }

  const { step, end, ticks } = scaleFor(chart);
  const afterLegend = box.y + legendHeight(chart, box.width);
  if (isHorizontalChart(chart)) {
    const group = chart.kind === "grouped-bar";
    const centered = chart.kind === "centered-bar";
    const rowHeight = chartRowHeight(chart);
    const labelWidth = chart.rows.reduce((longest, row) => Math.max(longest, painter.measure(row.label, 10)), 65);
    const left = box.x + Math.min(labelWidth + 10, box.width * 0.32);
    const plotWidth = box.x + box.width - 45 - left;
    const top = afterLegend + 13;
    const bottom = top + rowHeight * rows.length;
    if (!centered) {
      for (let tick = 0; tick <= ticks; tick += 1) {
        const x = left + tick * step * plotWidth / end;
        gridLine(x, top, x, bottom);
        painter.text(quantity(tick * step), x - 23, bottom + 4, 46, 9, { align: "center" });
      }
    }
    painter.text(chart.unit, left, bottom + (centered ? 7 : 20), plotWidth, 10, { align: "center" });
    for (const [index, row] of rows.entries()) {
      const y = top + rowHeight * index + 4;
      const labelY = y + (group ? (chart.labels.length - 1) * 7 : 0);
      painter.text(row.label, box.x, labelY, left - box.x - 7, 10, { align: "right" });
      const total = row.values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
      const usableWidth = centered ? plotWidth * 0.68 : plotWidth;
      let x = centered ? left + (plotWidth - total * usableWidth / end) / 2 : left;
      for (const [series, value] of row.values.entries()) {
        const barY = y + (group ? series * 14 : 0);
        const segment = (value ?? 0) * usableWidth / end;
        const fill = palette(series);
        if (group) {
          if (segment > 0) painter.rect(left, barY, segment, 11, fill);
          const labelX = left + segment + 5;
          painter.text(value === null ? "Sem dados" : quantity(value), labelX, barY - 1, box.x + box.width - labelX, 9, { bold: true });
          continue;
        }
        if (value === null || value === 0) continue;
        painter.rect(x, y, segment, 14, fill);
        const label = quantity(value);
        if (isStacked(chart) && value < total && segment >= painter.measure(label, 9, true) + 12) {
          painter.text(label, x, y + 1, segment, 9, { align: "center", bold: true, color: segmentInk(fill) });
        }
        x += segment;
      }
      if (!group) {
        const valueLabel = row.values.every((value) => value === null) ? "Sem dados" : quantity(total);
        painter.text(valueLabel, x + 5, y, box.x + box.width - x - 5, 10, { bold: true });
      }
    }
    return;
  }

  const left = box.x + 49;
  const plotWidth = box.width - 66;
  const top = afterLegend + 21;
  const bottom = box.y + box.height - verticalFooter(chart);
  const pointY = (value: number) => bottom - value * (bottom - top) / end;
  const slot = plotWidth / rows.length;
  painter.text(chart.unit, left, afterLegend + 5, plotWidth, 9);
  if (chart.monthly) {
    let first = 0;
    while (first < rows.length) {
      const semester = facultySemester(rows[first].label);
      let last = first + 1;
      while (last < rows.length && facultySemester(rows[last].label) === semester) last += 1;
      const x = left + first * slot;
      const width = (last - first) * slot;
      if (semester.endsWith(".2")) painter.rect(x, top, width, bottom - top, reportColor.paper);
      if (first > 0) gridLine(x, top, x, bottom);
      painter.text(semester, x, bottom + 23, width, 9, { bold: true, align: "center" });
      first = last;
    }
  }
  for (let tick = 0; tick <= ticks; tick += 1) {
    const value = tick * step;
    const y = pointY(value);
    gridLine(left, y, left + plotWidth, y);
    painter.text(quantity(value), box.x, y - 7, left - box.x - 9, 10, { align: "right" });
  }
  for (const [index, row] of rows.entries()) {
    const center = left + (index + 0.5) * slot;
    const label = chart.monthly ? months[Number(row.label.slice(5)) - 1] ?? row.label : row.label;
    if (slot > 22 || index % Math.ceil(26 / slot) === 0) {
      const labelWidth = Math.max(slot, 24);
      painter.text(label, center - labelWidth / 2, bottom + 7, labelWidth - 2, slot < 44 ? 8 : 10, { align: "center" });
    }
    const barWidth = Math.min(47, slot * 0.7);
    const annotated: number[] = [];
    const values = Array.from(row.values.entries());
    if (chart.reverseStack) values.reverse();
    let base = 0;
    for (const [series, value] of values) {
      if (value === null) continue;
      const fill = palette(series);
      if (chart.kind === "line") {
        const previous = rows[index - 1]?.values[series];
        const y = pointY(value);
        if (typeof previous === "number") painter.line(center - slot, pointY(previous), center, y, fill, 2, seriesPattern(series));
        painter.dot(center, y, 2.6, fill);
        if (slot >= 25 && annotated.every((prior) => Math.abs(prior - y) > 12)) {
          painter.text(chartText(value), center - slot / 2, y - 14, slot, 8, { align: "center", bold: true });
          annotated.push(y);
        }
      } else {
        const x = center - barWidth / 2;
        const y = pointY(base + value);
        const segment = pointY(base) - y;
        if (value > 0) painter.rect(x + 1, y, Math.max(barWidth - 2, 0.5), segment, fill);
        if (isStacked(chart)) {
          if (barWidth >= 23 && segment >= 14) {
            painter.text(chartText(value), x, y + segment / 2 - 5, barWidth, 8, { align: "center", bold: true, color: segmentInk(fill) });
          }
          base += value;
        }
      }
    }
    if (typeof row.reference === "number") {
      painter.text(chartText(row.reference), center - slot / 2, pointY(base) - 15, slot, 9, { align: "center", bold: true });
    }
  }
  if (chart.referenceLabel) painter.text(`${chart.referenceLabel} acima das barras.`, box.x, box.y + box.height - 20, box.width, 9);
  if (chart.category) painter.text(chart.category, left, bottom + 26, plotWidth, 10, { align: "center" });
}
