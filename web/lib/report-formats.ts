import "server-only";

import { renderAsync, Resvg } from "@resvg/resvg-js";
import { strToU8, zipSync } from "fflate";
import { createHash } from "node:crypto";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { csvCell } from "./faculty";
import { chartSeries, platformName, reportColor } from "./branding";
import type { AnalysisReport, AnalysisTable, Cell } from "./student-analyses";
import { scholarshipCharts } from "./scholarship-charts";
import { reportCharts, type ReportChart } from "./report-charts";
import { reportChartSvg } from "./report-chart-svg";
import { renderPreviewBands } from "./report-preview-png";
import { createZipPngCache } from "./zip-png-cache";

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
  const chart = scholarship ?? tableChart(reportCharts(report), table.id);
  return renderPng(chart ? chartSvg(report, chart) : tablePreview(report, table, limit).svg);
}

function tableChart(charts: ReportChart[], id: string) {
  const matching = charts.filter(({ tableId }) => tableId === id);
  return matching.length === 1 ? matching[0] : undefined;
}

function tablePreview(report: AnalysisReport, table: AnalysisTable, limit = 60) {
  const columns = table.headers.flatMap((label, index) =>
    index > 0 && !label.includes("%") && table.rows.some((row) => typeof row[index] === "number") ? [index] : []).slice(0, 4);
  const rows = table.rows.slice(0, limit);
  const width = 1180;
  const firstRowY = 161;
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
    const y = firstRowY + i * rowHeight;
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
  });
  const heading = `<text x="36" y="42" font-weight="bold" font-size="24">${xml(report.title)}</text>
      <text x="36" y="74">${xml(table.title)}</text>
      <text x="36" y="99" font-size="14">Dados fictícios · ${rows.length < table.rows.length ? `Primeiras ${limit} linhas; consulte o CSV` : xml(platformName)}</text>
      ${legend}`;
  const axis = signed ? `<path d="M${origin} 144 V${height - 9}" stroke="${reportColor.line}"/>` : "";
  const svg = (top: number, bottom: number, section: string, viewBox = "") =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${bottom - top}"${viewBox}>
    <rect width="${width}" height="${height}" fill="${reportColor.paper}"/><rect width="${width}" height="8" fill="${reportColor.yellow}"/>
    <g font-family="Rethink Sans, sans-serif" font-size="17" fill="${reportColor.ink}">
      ${top === 0 ? heading : ""}${axis}
      ${section}
    </g></svg>`;
  const fullSvg = svg(0, height, labels.join("") || '<text x="36" y="155">Sem dados no recorte.</text>');
  return {
    width,
    height,
    svg: fullSvg,
    bands: rows.length < 40 ? undefined : () => {
      // O eixo das barras com sinal atravessa a divisão entre as faixas.
      if (signed) return [fullSvg];
      const split = Math.ceil(rows.length / 2);
      const boundary = firstRowY - 22 + split * rowHeight;
      // As faixas mantêm as coordenadas originais, incluindo a linha vizinha para o recorte.
      return [
        svg(0, boundary, labels.slice(0, split + 1).join("")),
        svg(boundary, height, labels.slice(split - 1).join(""), ` viewBox="0 ${boundary} ${width} ${height - boundary}"`),
      ];
    },
  };
}

function chartSvg(report: AnalysisReport, chart: ReportChart) {
  return reportChartSvg(chart, { reportTitle: report.title });
}

export function chartPng(report: AnalysisReport, chart: ReportChart) {
  return renderPng(chartSvg(report, chart));
}

function pngOptions() {
  return {
    font: {
      fontFiles: [branding("RethinkSans-Regular.ttf"), branding("RethinkSans-Bold.ttf")],
      defaultFontFamily: "Rethink Sans",
      loadSystemFonts: false,
    },
  };
}

function renderPng(svg: string) {
  return new Resvg(svg, pngOptions()).render().asPng();
}

const zipRenderBatchSize = 3;
const workloadZipPngs = createZipPngCache(64, 8 * 1024 * 1024);

async function zipFontVersion(files: string[]) {
  const versions = await Promise.all(files.map(async (file) => {
    const { dev, ino, size, mtimeNs, ctimeNs } = await stat(file, { bigint: true });
    return [file, dev, ino, size, mtimeNs, ctimeNs].join(":");
  }));
  return versions.join("|");
}

export async function reportZip(reports: AnalysisReport[]) {
  const files: Record<string, Uint8Array> = {};
  const rendered = new Map<string, Uint8Array>();
  const options = pngOptions();
  files["LEIA-ME.txt"] = strToU8(reports.map((report) => [
    report.title, "Origem: demonstração com dados fictícios.", report.context, ...report.notes,
  ].filter(Boolean).join("\r\n")).join("\r\n\r\n"));
  for (const report of reports) {
    for (const table of report.tables) files[`${report.id}/${table.id}.csv`] = strToU8(reportCsv(table));
    const images = new Map<string, string>();
    let workloadPreview: ReturnType<typeof tablePreview> | undefined;
    if (report.id === "bolsas") {
      const charts = scholarshipCharts(report);
      for (const table of report.tables) {
        const chart = charts.find(({ id }) => id === table.id);
        if (chart) images.set(`${report.id}/${table.id}.png`, chartSvg(report, chart));
      }
    } else {
      const charts = reportCharts(report);
      const table = report.tables[0];
      if (table) {
        const chart = tableChart(charts, table.id);
        if (chart) {
          images.set(`${report.id}/${table.id}.png`, chartSvg(report, chart));
        } else {
          const preview = tablePreview(report, table);
          images.set(`${report.id}/${table.id}.png`, preview.svg);
          if (report.id === "carga-horaria" && table.id === "docentes") workloadPreview = preview;
        }
      }
      for (const [index, chart] of charts.entries()) {
        images.set(`${report.id}/graficos/grafico-${index + 1}.png`, chartSvg(report, chart));
      }
    }
    // O PNG do resumo pode repetir um dos gráficos com outro caminho no pacote.
    const pending = [...new Set(images.values())].filter((svg) => !rendered.has(svg));
    const fontVersion = report.id === "carga-horaria" && pending.length
      ? await zipFontVersion(options.font.fontFiles).catch(() => undefined) : undefined;
    for (let offset = 0; offset < pending.length; offset += zipRenderBatchSize) {
      await Promise.all(pending.slice(offset, offset + zipRenderBatchSize).map(async (svg) => {
        const render = async () => {
          if (workloadPreview?.svg === svg && workloadPreview.bands) {
            const { width, height, bands } = workloadPreview;
            const png = await renderPreviewBands(width, height, bands(), options).catch(() => undefined);
            if (png) return png;
          }
          return (await renderAsync(svg, options)).asPng();
        };
        const key = fontVersion && createHash("sha256").update(fontVersion).update("\0").update(svg).digest("hex");
        rendered.set(svg, key ? await workloadZipPngs.get(key, render) : await render());
      }));
    }
    for (const [path, svg] of images) files[path] = rendered.get(svg)!;
  }
  return zipSync(files);
}
