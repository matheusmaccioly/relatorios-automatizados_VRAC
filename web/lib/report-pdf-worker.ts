import "server-only";

import { join } from "node:path";
import { Worker } from "node:worker_threads";
import type { PdfRequest, PdfResult } from "./report-pdf.worker";

let worker: Worker | undefined;
let queue = Promise.resolve();
const recycleAfterPdfBytes = 2 * 1024 * 1024;

function openWorker() {
  const thread = new Worker(join(process.cwd(), ".pdf-worker", "report-pdf.worker.js"), {
    execArgv: ["--conditions=react-server"],
    // Limita a área de objetos novos do V8. O restante do heap pode crescer para relatórios grandes.
    resourceLimits: { maxYoungGenerationSizeMb: 32 },
  });
  const forgetThread = () => {
    if (worker === thread) worker = undefined;
  };
  thread.on("error", forgetThread);
  thread.once("exit", forgetThread);
  return thread;
}

async function render(request: PdfRequest): Promise<Uint8Array<ArrayBuffer>> {
  const thread = worker ??= openWorker();
  thread.ref();
  try {
    const bytes = await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
      function cleanup() {
        thread.off("message", onMessage);
        thread.off("error", onError);
        thread.off("exit", onExit);
      }
      function onMessage(result: PdfResult) {
        cleanup();
        if ("error" in result) reject(new Error(result.error));
        else resolve(result.bytes);
      }
      function onError(error: unknown) {
        cleanup();
        reject(error);
      }
      function onExit(code: number) {
        onError(new Error(`O worker de PDF encerrou com código ${code}.`));
      }
      thread.once("message", onMessage);
      thread.once("error", onError);
      thread.once("exit", onExit);
      try {
        thread.postMessage(request);
      } catch (error) {
        onError(error);
      }
    });
    // Arquivos grandes deixam mais temporários no heap. Libera o worker antes do próximo PDF.
    if (bytes.byteLength >= recycleAfterPdfBytes) await thread.terminate();
    return bytes;
  } finally {
    thread.unref();
  }
}

export function reportPdfInWorker(request: PdfRequest) {
  const result = queue.then(() => render(request));
  // Um PDF por vez por processo, mesmo quando vários downloads chegam juntos.
  queue = result.then(() => {}, () => {});
  return result;
}
