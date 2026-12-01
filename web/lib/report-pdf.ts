import "server-only";

import PDFDocument from "pdfkit";
import { join } from "node:path";
import { setImmediate } from "node:timers/promises";
import { chartSeries, platformName, reportColor as color } from "./branding";
import { chartText as format, reportCharts, type ReportChart } from "./report-charts";
import { facultySemester } from "./faculty-history";
import { chartRowHeight, chartPlotHeight, drawChartPlot, isHorizontalChart, type ChartPainter } from "./report-chart-plot";
import { drawPdfLogo } from "./report-pdf-branding";
import { scholarshipIndicators } from "./scholarship-charts";
import type { AnalysisReport, Cell } from "./student-analyses";

const asset = (name: string) => join(process.cwd(), "public", "vrac", "branding", name);
const area = (report: AnalysisReport) => ["alunos", "bolsas", "pagantes"].includes(report.id) ? "Alunos" : "Docentes";
const pageWidth = 960;
const pageHeight = 540;
const left = 36;
const width = 888;
const bodyTop = 112;
const bodyEnd = 486;
export async function reportPdf(reports: AnalysisReport[], department?: string): Promise<Buffer> {
  const doc = new PDFDocument({ size: [pageWidth, pageHeight], margin: 0, autoFirstPage: false,
    info: { Title: `${platformName} | Síntese visual dos resultados`, Subject: "Demonstração com dados fictícios" } });
  let bytes = Buffer.allocUnsafe(64 * 1024);
  let length = 0;
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => {
      const nextLength = length + chunk.length;
      if (nextLength > bytes.length) {
        const expanded = Buffer.allocUnsafe(Math.max(nextLength, bytes.length * 2));
        bytes.copy(expanded, 0, 0, length);
        bytes = expanded;
      }
      chunk.copy(bytes, length);
      length = nextLength;
    });
    doc.on("end", () => resolve(bytes.subarray(0, length)));
    doc.on("error", reject);
  });
  doc.registerFont("Regular", asset("RethinkSans-Regular.ttf"));
  doc.registerFont("Bold", asset("RethinkSans-Bold.ttf"));
  doc.registerFont("Editorial", asset("Literata-Regular.ttf"));

  let pageNumber = 0;
  type TextOptions = PDFKit.Mixins.TextOptions;
  function write(value: string, x: number, y: number, w: number, size: number, font = "Regular", options: TextOptions = {}) {
    doc.font(font).fontSize(size).fillColor(color.ink).text(value, x, y, { width: w, ...options });
  }
  function rect(x: number, y: number, w: number, h: number, fill: string, radius = 0) {
    if (radius) doc.roundedRect(x, y, w, h, radius).fill(fill);
    else doc.rect(x, y, w, h).fill(fill);
  }
  function line(x: number, y: number, x2: number, y2: number) {
    doc.lineWidth(0.6).strokeColor(color.line).moveTo(x, y).lineTo(x2, y2).stroke();
  }
  function page(kicker: string, title: string) {
    doc.addPage();
    pageNumber += 1;
    rect(0, 0, pageWidth, pageHeight, color.paper);
    write(kicker.toLocaleUpperCase("pt-BR"), left, 25, width, 11, "Editorial", { characterSpacing: 0.8 });
    write(title, left, 49, width, 29, "Bold");
    rect(left, 91, 46, 5, color.yellow);
    line(left, 507, left + width, 507);
    write(`${platformName}  ·  Dados fictícios`, left, 515, 770, 9);
    write(String(pageNumber).padStart(2, "0"), 860, 514, 64, 10, "Bold", { align: "right" });
  }

  const consolidated = reports.length > 1;
  page("PUC-Rio · Análises acadêmicas", "Síntese visual dos resultados");
  rect(left, 124, 550, 348, color.yellow, 6);
  write(consolidated ? "Docentes, carga horária\ne matrículas" : reports[0].title, 60, 150, 495, 39, "Bold");
  write("Resultados consolidados e gráficos", 60, 328, 495, 19, "Editorial");
  write(consolidated ? `${reports.length} análises neste relatório` : area(reports[0]), 60, 378, 495, 15, "Bold");
  write("Tabelas detalhadas disponíveis na aplicação e no ZIP.", 60, 426, 490, 13);
  await drawPdfLogo(doc);
  write("Origem dos dados", 630, 267, 280, 12, "Editorial");
  write("Demonstração com dados fictícios", 630, 290, 280, 18, "Bold");
  if (consolidated) write(`Departamento: ${department || "Todos"}`, 630, 345, 280, 13, "Bold");
  write("Filtros aplicados ao final do relatório.", 630, consolidated ? 368 : 350, 280, 13);
  const generatedAt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date());
  write(`Gerado em ${generatedAt} (Brasília)`, 630, 402, 280, 12);

  if (consolidated) {
    page("Roteiro de leitura", "Análises deste relatório");
    for (const [index, report] of reports.entries()) {
      const y = 115 + index * 45;
      rect(left, y, 52, 34, color.yellow, 4);
      write(String(index + 1).padStart(2, "0"), left, y + 6, 52, 16, "Bold", { align: "center" });
      write(report.title, 108, y + 4, 670, 19);
      write(area(report), 794, y + 7, 130, 12, "Editorial", { align: "right" });
      line(108, y + 36, 924, y + 36);
    }
  }

  const chartGap = 12;
  const chartInset = 20;
  const chartTitleHeight = 31;
  const plotWidth = width - chartInset * 2;
  const chartHeight = (chart: ReportChart, rows: number) => chart.singleValue ? 88 : chartTitleHeight + chartPlotHeight(chart, rows, plotWidth);
  const painter: ChartPainter = {
    rect,
    line(x, y, x2, y2, stroke, thickness, pattern) {
      if (pattern) doc.dash(pattern[0], { space: pattern[1] });
      doc.lineWidth(thickness).strokeColor(stroke).moveTo(x, y).lineTo(x2, y2).stroke();
      if (pattern) doc.undash();
    },
    dot(x, y, radius, fill) {
      doc.circle(x, y, radius).fill(fill);
    },
    text(value, x, y, w, size, { align = "left", bold = false, color: ink = color.ink } = {}) {
      doc.font(bold ? "Bold" : "Regular").fontSize(size).fillColor(ink)
        .text(value, x, y, { width: w, align, height: size * 1.5, ellipsis: true });
    },
    measure(value, size, bold) {
      return doc.font(bold ? "Bold" : "Regular").fontSize(size).widthOfString(value);
    },
  };
  function drawChart(chart: ReportChart, y: number, rows: ReportChart["rows"], offset: number, height: number) {
    rect(left, y, width, height, color.white, 6);
    write(chart.title, left + chartInset, y + 12, 720, 15, "Bold");
    if (chart.singleValue) {
      const row = rows[0];
      write(`Unidade: ${chart.unit}`, left + chartInset, y + 33, 720, 10);
      write(`${format(row.values[0])}  ${row.label}`, left + chartInset, y + 51, 840, 15, "Bold");
      return;
    }
    if (chart.rows.length > rows.length) {
      write(`${offset + 1}–${offset + rows.length} de ${chart.rows.length}`, 790, y + 15, 110, 10, "Regular", { align: "right" });
    }
    drawChartPlot(painter, chart, rows, {
      x: left + chartInset, y: y + chartTitleHeight, width: plotWidth, height: height - chartTitleHeight,
    });
  }

  function drawAnalysis(report: AnalysisReport, index: number) {
    const kicker = consolidated ? `${area(report)} · ${String(index + 1).padStart(2, "0")}` : area(report);
    const chartList = reportCharts(report);
    const metrics: AnalysisReport["metrics"] = report.id === "bolsas" && report.metrics.length ? scholarshipIndicators.map(([name, label]) => ({
      label, value: report.metrics.find((metric) => metric.label === name)?.value ?? null,
    })) : report.metrics;
    page(kicker, report.title);
    let y = bodyTop;
    if (metrics.length) {
      const cardWidth = Math.min(288, (width - 12 * (metrics.length - 1)) / metrics.length);
      for (const [i, metric] of metrics.entries()) {
        const x = left + i * (cardWidth + 12);
        rect(x, y, cardWidth, 66, i === 0 ? color.paleYellow : color.white, 6);
        write(metric.label, x + 14, y + 8, cardWidth - 28, 12, "Bold");
        const unit = typeof metric.value !== "number" ? "" : metric.unit ?? (metric.label.startsWith("%") ? "%" : "");
        write(`${format(metric.value)}${unit}`, x + 14, y + 25, cardWidth - 28, 25, "Bold");
      }
      y += 66 + chartGap;
    }
    if (!chartList.length) {
      if (!report.metrics.length || !report.tables.some((table) => table.rows.length)) {
        rect(left, y, width, 108, color.white, 6);
        write(report.tables.length ? "Sem dados no recorte" : "Análise indisponível", 56, y + 18, 830, 19, "Bold");
        write(report.notes[0] ?? "Nenhum resultado no recorte selecionado.", 56, y + 50, 830, 14);
      }
      return;
    }
    for (const [index, model] of chartList.entries()) {
      let chart = model;
      if (chartHeight(chart, isHorizontalChart(chart) ? 1 : 0) > bodyEnd - bodyTop) {
        const colors = chart.colors ?? chartSeries;
        const perPage = 18;
        for (let start = 0; start < chart.labels.length; start += perPage) {
          page(`${kicker} · Legenda do gráfico`, report.title);
          rect(left, bodyTop, width, bodyEnd - bodyTop, color.white, 6);
          write(chart.title, left + chartInset, bodyTop + 15, plotWidth, 15, "Bold");
          for (const [i, label] of chart.labels.slice(start, start + perPage).entries()) {
            const labelY = bodyTop + 48 + i * 17;
            const series = start + i;
            const available = chart.rows.some((row) => typeof row.values[series] === "number");
            rect(left + chartInset, labelY + 2, 9, 9, colors[series % colors.length], 1);
            write(available ? label : `${label} · sem dados`, left + chartInset + 19, labelY, plotWidth - 22, 10);
          }
        }
        chart = { ...chart, legend: false };
        page(`${kicker} · Continuação`, report.title);
        y = bodyTop;
      }
      const isHorizontal = isHorizontalChart(chart);
      const fullLimit = isHorizontal ? Math.floor((bodyEnd - bodyTop - chartHeight(chart, 0)) / chartRowHeight(chart))
        : chart.monthly ? 28 : 18;
      let offset = 0;
      while (offset < chart.rows.length) {
        const firstWithMetrics = index === 0 && offset === 0 && report.metrics.length > 0;
        const rowsOnCurrentPage = firstWithMetrics && isHorizontal
          ? Math.floor((bodyEnd - y - chartHeight(chart, 0)) / chartRowHeight(chart)) : fullLimit;
        const availableRows = rowsOnCurrentPage > 0 ? rowsOnCurrentPage : fullLimit;
        const targetRows = Math.min(availableRows, chart.rows.length - offset);
        if (offset > 0 || y + chartHeight(chart, targetRows) > bodyEnd) {
          page(`${kicker} · Continuação`, report.title);
          y = bodyTop;
        }
        let end = offset + targetRows;
        if (chart.monthly && end < chart.rows.length) {
          while (end > offset + 1 && facultySemester(chart.rows[end - 1].label) === facultySemester(chart.rows[end].label)) end -= 1;
        }
        const chartRows = chart.rows.slice(offset, end);
        const next = chartList[index + 1];
        const minHeight = chartHeight(chart, chartRows.length);
        const sharesPage = end === chart.rows.length && next && y + minHeight + chartGap + chartHeight(next, next.rows.length) <= bodyEnd;
        const height = isHorizontal || sharesPage ? minHeight : Math.max(minHeight, Math.min(bodyEnd - y, 310));
        drawChart(chart, y, chartRows, offset, height);
        y += height + chartGap;
        const repeatPoint = !chart.monthly && chart.kind === "line" && end < chart.rows.length;
        offset = repeatPoint ? end - 1 : end;
      }
    }
  }

  for (const [index, report] of reports.entries()) drawAnalysis(report, index);

  page("Contexto dos resultados", "Filtros e observações");
  let contextY = bodyTop;
  for (const report of reports) {
    const paragraphs = [report.context || "Filtros iniciais da análise.", ...report.notes];
    const heights = paragraphs.map((value) => doc.font("Regular").fontSize(12).heightOfString(value, { width: width - 36 }));
    const blockHeight = 53 + heights.reduce((total, height) => total + height + 5, 0);
    if (contextY + blockHeight > bodyEnd) {
      page("Contexto dos resultados · Continuação", "Filtros e observações");
      contextY = bodyTop;
    }
    rect(left, contextY, width, blockHeight, color.white, 6);
    write(report.title, 54, contextY + 10, width - 36, 16, "Bold");
    let paragraphY = contextY + 35;
    for (const [index, value] of paragraphs.entries()) {
      write(value, 54, paragraphY, width - 36, 12);
      paragraphY += heights[index] + 5;
    }
    contextY += blockHeight + 9;
  }

  const workload = reports.find((report) => report.id === "carga-horaria");
  const faculty = workload?.tables.find((table) => table.id === "docentes");
  const classes = workload?.tables.find((table) => table.id === "turmas");
  if (faculty?.rows.length && classes) {
    const byFaculty = new Map<Cell, Cell[][]>();
    for (const row of classes.rows) {
      const rows = byFaculty.get(row[0]) ?? [];
      rows.push(row);
      byFaculty.set(row[0], rows);
    }
    const byGroup = new Map<Cell, Cell[][]>();
    for (const row of faculty.rows) {
      const rows = byGroup.get(row[2]) ?? [];
      rows.push(row);
      byGroup.set(row[2], rows);
    }
    type GridCell = { text: string; height: number; singleLine: boolean };
    function gridColumns(widths: number[], header = false) {
      return {
        widths,
        totalWidth: widths.reduce((total, column) => total + column, 0),
        font: header ? "Bold" : "Regular",
        size: header ? 10 : 11,
        measurements: widths.map(() => new Map<Cell, GridCell>()),
      };
    }
    const facultyWidths = [131, 90, 155, 157, 100, 112, 143];
    const classWidths = [351, 130, 77, 75, 116, 117];
    const facultyColumns = gridColumns(facultyWidths);
    const classColumns = gridColumns(classWidths);
    function measureGrid(values: Cell[], columns: ReturnType<typeof gridColumns>) {
      doc.font(columns.font).fontSize(columns.size);
      const lineHeight = doc.currentLineHeight(true);
      let height = 23;
      const cells = values.map((value, i) => {
        const measurements = columns.measurements[i];
        let cell = measurements.get(value);
        if (!cell) {
          const text = format(value);
          const height = doc.heightOfString(text, { width: columns.widths[i] - 16 });
          // PDFKit pode substituir hifens suaves ou interpretar quebras explícitas.
          const singleLine = Math.abs(height - lineHeight) < 1e-6 && !/[\n\r\v\f\u0085\u00ad\u2028\u2029]/u.test(text);
          cell = { text, height, singleLine };
          if (measurements.size < 128) measurements.set(value, cell);
        }
        height = Math.max(height, cell.height + 10);
        return cell;
      });
      return { cells, columns, height };
    }
    const facultyHeader = measureGrid(
      ["Vínculo fictício", "Alocação", "Categoria funcional", "Indicador de CH", "Horas Reais", "CH Contratada", "Cobertura"],
      gridColumns(facultyWidths, true),
    );
    const classHeader = measureGrid(
      ["Disciplina e turma", "Oferta", "Nível", "Créditos", "CH na disciplina", "Vagas ocupadas"],
      gridColumns(classWidths, true),
    );
    let y = bodyEnd;
    function grid({ columns, cells, height }: ReturnType<typeof measureGrid>, x: number, fill: string) {
      rect(x, y, columns.totalWidth, height, fill);
      for (const [i, cell] of cells.entries()) {
        const width = columns.widths[i];
        if (cell.singleLine) {
          doc.font(columns.font).fontSize(columns.size).fillColor(color.ink)
            .text(cell.text, x + 8, y + 4, { lineBreak: false });
        } else {
          write(cell.text, x + 8, y + 4, width - 16, columns.size, columns.font);
        }
        x += width;
      }
      y += height;
    }
    function groupHeading(group: Cell, continuation = false) {
      write(`${format(group)}${continuation ? " · Continuação" : ""}`, left, y, width, 16, "Bold");
      y += 28;
      grid(facultyHeader, left, color.yellow);
    }
    async function appendixPage(continuation = false) {
      page(continuation ? "Anexo · Carga horária · Continuação" : "Anexo · Carga horária", "Turmas por docente");
      y = bodyTop;
      if (pageNumber % 64 === 0) await setImmediate();
    }
    for (const [group, people] of byGroup) {
      if (y + 155 > bodyEnd) await appendixPage(y !== bodyEnd);
      groupHeading(group);
      for (const person of people) {
        const [id, allocation, , category, real, contracted, indicator, coverage] = person;
        const summary = measureGrid([id, allocation, category, indicator, real, contracted, coverage], facultyColumns);
        const courses = (byFaculty.get(id) ?? []).filter((row) => row[1] !== null || row[2] !== "Sem turmas registradas");
        const courseCells = courses.map((row) => [[row[2], row[3] && `Turma ${row[3]}`].filter(Boolean).join(" · "), row[1], ...row.slice(4)]);
        const firstCourse = courseCells[0] ? measureGrid(courseCells[0], classColumns) : undefined;
        if (y + summary.height + classHeader.height + (firstCourse?.height ?? 25) > bodyEnd) {
          await appendixPage(true);
          groupHeading(group, true);
        }
        grid(summary, left, color.paleYellow);
        if (!courseCells.length) {
          write("Sem turmas registradas", 66, y + 5, 830, 11);
          y += 31;
          continue;
        }
        grid(classHeader, 58, color.neutral);
        for (const [index, row] of courseCells.entries()) {
          const course = index === 0 && firstCourse ? firstCourse : measureGrid(row, classColumns);
          if (y + course.height > bodyEnd) {
            await appendixPage(true);
            groupHeading(group, true);
            grid(summary, left, color.paleYellow);
            grid(classHeader, 58, color.neutral);
          }
          grid(course, 58, index % 2 === 0 ? color.white : color.paper);
        }
        y += 9;
      }
      y += 10;
    }
  }

  doc.end();
  return done;
}
