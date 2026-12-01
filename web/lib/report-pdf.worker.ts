import { parentPort } from "node:worker_threads";
import { reportPdf } from "./report-pdf";
import type { AnalysisReport } from "./student-analyses";

export type PdfRequest = { reports: AnalysisReport[]; department?: string };
export type PdfResult = { bytes: Uint8Array<ArrayBuffer> } | { error: string };

const channel = parentPort;
if (!channel) throw new Error("O renderizador de PDF deve ser executado em um worker.");

channel.on("message", async ({ reports, department }: PdfRequest) => {
  try {
    const bytes = Uint8Array.from(await reportPdf(reports, department));
    channel.postMessage({ bytes } satisfies PdfResult, [bytes.buffer]);
  } catch (error) {
    channel.postMessage({ error: error instanceof Error ? error.message : String(error) } satisfies PdfResult);
  }
});
