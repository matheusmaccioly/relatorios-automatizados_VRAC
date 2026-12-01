import { FacultyInputError } from "../../../../../lib/faculty";
import { getReports } from "../../../../../lib/report-data";
import { chartPng, reportCsv, reportPng, reportZip } from "../../../../../lib/report-formats";
import { reportCharts } from "../../../../../lib/report-charts";

import { reportPdf } from "../../../../../lib/report-pdf";
import { reportPdfInWorker } from "../../../../../lib/report-pdf-worker";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const contentType = {
  csv: "text/csv; charset=utf-8", png: "image/png", pdf: "application/pdf", zip: "application/zip",
};

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const query = new URL(request.url).searchParams;
  const raw = Object.fromEntries([...new Set(query.keys())].map((key) => {
    const values = query.getAll(key);
    return [key, values.length === 1 ? values[0] : values];
  }));
  try {
    const formato = raw.formato ?? "pdf";
    if (formato !== "csv" && formato !== "png" && formato !== "pdf" && formato !== "zip") {
      throw new FacultyInputError("Selecione um formato disponível.");
    }
    const reports = await getReports(id, raw);
    const report = reports[0];
    const chartIndex = raw.grafico;
    const chart = chartIndex === undefined ? undefined : typeof chartIndex === "string" && /^\d{1,4}$/u.test(chartIndex) &&
      formato === "png" && id !== "completo" && raw.tabela === undefined ? reportCharts(report)[Number(chartIndex)] : undefined;
    if (chartIndex !== undefined && !chart) throw new FacultyInputError("Selecione um gráfico disponível.");
    const table = raw.tabela ? report.tables.find((item) => item.id === raw.tabela) : report.tables[0];
    if ((formato === "csv" || formato === "png") && (!(chart || table) || id === "completo")) {
      throw new FacultyInputError("Selecione uma tabela disponível.");
    }
    let content: string | Uint8Array<ArrayBuffer>;
    switch (formato) {
      case "csv": content = reportCsv(table!); break;
      case "png": content = Uint8Array.from(chart ? chartPng(report, chart) : await reportPng(report, table!)); break;
      case "zip": content = Uint8Array.from(await reportZip(reports)); break;
      case "pdf": content = id === "completo" ? await reportPdfInWorker({
        reports, department: typeof raw.departamento === "string" ? raw.departamento : undefined,
      }) : Uint8Array.from(await reportPdf(reports)); break;
    }
    const suffix = chart ? `-grafico-${Number(chartIndex) + 1}` : (formato === "csv" || formato === "png") && table ? `-${table.id}` : "";
    return new Response(content, { headers: {
      ...headers, "Content-Type": contentType[formato],
      "Content-Disposition": `attachment; filename="vrac-${id}${suffix}-ficticio.${formato}"`,
    } });
  } catch (error) {
    const invalid = error instanceof FacultyInputError;
    return Response.json({ message: invalid ? error.message : "Relatório indisponível para este recorte." },
      { status: invalid ? 400 : 503, headers });
  }
}
