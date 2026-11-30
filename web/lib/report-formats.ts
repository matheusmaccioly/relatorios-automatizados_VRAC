import "server-only";

import { Resvg } from "@resvg/resvg-js";
import { strToU8, zipSync } from "fflate";
import { join } from "node:path";
import { csvCell } from "./faculty";
import { chartSeries, platformName, reportColor } from "./branding";
import type { AnalysisReport, AnalysisTable, Cell } from "./student-analyses";
import { scholarshipCharts } from "./scholarship-charts";
import { reportCharts, type ReportChart } from "./report-charts";
import { reportChartSvg } from "./report-chart-svg";

const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const text = (cell: Cell) => cell === null ? "Sem dados" : typeof cell === "number" ? number.format(cell) : cell;
const branding = (name: string) => join(process.cwd(), "public", "vrac", "branding", name);

export function reportCsv(table: AnalysisTable) {
  const rows = [table.headers, ...table.rows];
  return `\uFEFF${rows.map((row) => row.map((cell) => cell === null ? "" : csvCell(cell)).join(";")).join("\r\n")}\r\n`;
}

const xml = (input: string) => input.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export async function reportPng(report: AnalysisReport, table: AnalysisTable, limit = 60) {
  const scholarship = report.id === "bolsas" ? scholarshipCharts(report).find(({ id }) => id === table.id) : undefined;
  const models = scholarship ? [] : reportCharts(report).filter(({ tableId }) => tableId === table.id);
  const model = scholarship ?? (models.length === 1 ? models[0] : undefined);
  if (model) return chartPng(report, model);
  const columns = table.headers.flatMap((label, index) =>
    index > 0 && !label.includes("%") && table.rows.some((row) => typeof row[index] === "number") ? [index] : []).slice(0, 4);
  const rows = table.rows.slice(0, limit);
  const rowHeight = Math.max(42, columns.length * 22 + 14);
  const height = 163 + Math.max(rows.length, 1) * rowHeight;
  const max = Math.max(1, ...rows.flatMap((row) => columns.map((column) =>
    typeof row[column] === "number" ? Math.abs(row[column]) : 0)));
  const signed = rows.some((row) => columns.some((column) => typeof row[column] === "number" && row[column] < 0));
  const origin = signed ? 760 : 520;
  const legend = columns.map((column, i) => {
    const x = 36 + 280 * i;
    return `<rect x="${x}" y="119" width="13" height="13" fill="${chartSeries[i]}"/>
      <text x="${x + 21}" y="131" font-size="15">${xml(table.headers[column])}</text>`;
  }).join("");
  const labels = rows.map((row, i) => {
    const y = 161 + i * rowHeight;
    const label = row.slice(0, columns[0] ?? 1).filter((cell) => cell !== null).map(text).join(" · ");
    return `<text x="36" y="${y}">${xml(label.length > 48 ? label.slice(0, 47) + "…" : label)}</text>
      ${columns.map((column, index) => {
        const amount = row[column];
        const barY = y + index * 22;
        const width = typeof amount === "number" ? Math.abs(amount) * (signed ? 240 : 480) / max : 0;
        const x = typeof amount === "number" && amount < 0 ? origin - width : origin;
        return `<rect x="${x}" y="${barY - 14}" width="${width}" height="15" fill="${chartSeries[index]}"/>
          <text x="1020" y="${barY}" font-size="15">${xml(text(amount))}</text>`;
      }).join("")}`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1180" height="${height}">
    <rect width="1180" height="${height}" fill="${reportColor.paper}"/><rect width="1180" height="8" fill="${reportColor.yellow}"/>
    <g font-family="Rethink Sans, sans-serif" font-size="17" fill="${reportColor.ink}">
      <text x="36" y="42" font-weight="bold" font-size="24">${xml(report.title)}</text>
      <text x="36" y="74">${xml(table.title)}</text>
      <text x="36" y="99" font-size="14">Dados fictícios · ${rows.length < table.rows.length ? `Primeiras ${limit} linhas; consulte o CSV` : xml(platformName)}</text>
      ${legend}${signed ? `<path d="M${origin} 144 V${height - 9}" stroke="${reportColor.line}"/>` : ""}
      ${labels || '<text x="36" y="155">Sem dados no recorte.</text>'}
    </g></svg>`;
  return renderPng(svg);
}

export function chartPng(report: AnalysisReport, chart: ReportChart) {
  return renderPng(reportChartSvg(chart, { reportTitle: report.title }));
}

function renderPng(svg: string) {
  return new Resvg(svg, {
    font: {
      fontFiles: [branding("RethinkSans-Regular.ttf"), branding("RethinkSans-Bold.ttf")],
      defaultFontFamily: "Rethink Sans",
      loadSystemFonts: false,
    },
  }).render().asPng();
}

export async function reportZip(reports: AnalysisReport[]) {
  const files: Record<string, Uint8Array> = {};
  files["LEIA-ME.txt"] = strToU8(reports.map((report) => [
    report.title, "Origem: demonstração com dados fictícios.", report.context, ...report.notes,
  ].filter(Boolean).join("\r\n")).join("\r\n\r\n"));
  for (const report of reports) {
    for (const table of report.tables) files[`${report.id}/${table.id}.csv`] = strToU8(reportCsv(table));
    const charts = report.id === "bolsas" ? scholarshipCharts(report).map(({ id }) => id) : [report.tables[0]?.id];
    for (const table of report.tables) {
      if (charts.includes(table.id)) files[`${report.id}/${table.id}.png`] = await reportPng(report, table);
    }
    if (report.id !== "bolsas") {
      for (const [index, chart] of reportCharts(report).entries()) {
        files[`${report.id}/graficos/grafico-${index + 1}.png`] = chartPng(report, chart);
      }
    }
  }
  return zipSync(files);
}
