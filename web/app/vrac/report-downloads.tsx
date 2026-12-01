"use client";

import { useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from "react";

const defaultError = "Não foi possível preparar o arquivo. Tente novamente.";

type DownloadStatus = { message: string; retry?: string };

export function ReportDownloads({ children }: { children: ReactNode }) {
  const downloading = useRef(false);
  const trigger = useRef<HTMLElement | null>(null);
  const [status, setStatus] = useState<DownloadStatus>();
  const retry = status?.retry;

  async function download(href: string, initiator?: HTMLElement | null) {
    if (downloading.current) {
      setStatus({ message: "Aguarde o arquivo atual para iniciar outra exportação." });
      return;
    }
    if (initiator !== undefined) trigger.current = initiator;
    downloading.current = true;
    setStatus({ message: "Preparando arquivo…" });
    try {
      const response = await fetch(href, { cache: "no-store" });
      if (!response.ok) {
        const error = await response.json().catch(() => null);
        throw new Error(typeof error?.message === "string" ? error.message : defaultError);
      }
      const disposition = response.headers.get("Content-Disposition");
      const filename = disposition?.match(/^attachment;\s*filename="([^"/\\]+)"$/iu)?.[1];
      if (!filename) throw new Error(defaultError);

      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1_000);
      setStatus({ message: "Download iniciado." });
    } catch (error) {
      setStatus({ message: error instanceof Error && error.name !== "TypeError" ? error.message : defaultError, retry: href });
    } finally {
      downloading.current = false;
    }
  }

  function onClick(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest<HTMLAnchorElement>("a[data-report-download]");
    if (!link || link.origin !== window.location.origin) return;
    event.preventDefault();
    void download(link.href, link);
  }

  function onSubmit(event: FormEvent<HTMLDivElement>) {
    const form = event.target;
    if (event.defaultPrevented || !(form instanceof HTMLFormElement) || !form.hasAttribute("data-report-download")) return;
    const href = new URL(form.action);
    if (href.origin !== window.location.origin) return;
    event.preventDefault();
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    for (const [name, value] of new FormData(form, submitter ?? undefined)) {
      if (typeof value === "string") href.searchParams.append(name, value);
    }
    void download(href.href, submitter instanceof HTMLElement ? submitter : form.querySelector("summary"));
  }

  return (
    <div onClick={onClick} onSubmit={onSubmit}>
      {children}
      <span className="download-announcement" role="status" aria-atomic="true">{status?.message}</span>
      <div className="download-feedback" hidden={!status}>
        <p aria-hidden="true">{status?.message}</p>
        {retry && <button className="download-feedback-action" type="button" onClick={() => {
          trigger.current?.focus();
          void download(retry);
        }}>
          Tentar novamente
        </button>}
        {status && <button className="download-feedback-action" type="button" onClick={() => {
          trigger.current?.focus();
          setStatus(undefined);
        }}>
          Fechar
        </button>}
      </div>
    </div>
  );
}
