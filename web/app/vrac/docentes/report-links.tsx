import type { ReactNode } from "react";
import { ExportMenu } from "../export-menu";

export function facultyReportQuery(csvHref: string) {
  return csvHref.split("?")[1] ?? "";
}

export function FacultyReportLinks({ id, csvHref, csvLabel = "Dados (CSV)", showOther = true, children }: {
  id: string; csvHref: string; csvLabel?: string; showOther?: boolean; children?: ReactNode;
}) {
  const query = facultyReportQuery(csvHref);
  const formats = showOther && process.env.VRAC_DATA_MODE === "synthetic-file";
  const params = new URLSearchParams(query);
  function reportHref(format: "pdf" | "zip") {
    params.set("formato", format);
    return `/vrac/api/relatorios/${id}?${params}`;
  }
  return (
    <ExportMenu>
      {formats && <a href={reportHref("pdf")} data-report-download>Relatório (PDF)</a>}
      <a href={csvHref} data-report-download>{csvLabel}</a>
      {children}
      {formats && <a href={reportHref("zip")} data-report-download>Pacote completo (ZIP)</a>}
    </ExportMenu>
  );
}
