export function facultyReportQuery(csvHref: string) {
  return csvHref.split("?")[1] ?? "";
}

export function FacultyReportLinks({ id, csvHref, csvLabel = "Baixar CSV", showOther = true }: {
  id: string; csvHref: string; csvLabel?: string; showOther?: boolean;
}) {
  const query = facultyReportQuery(csvHref);
  const path = `/vrac/api/relatorios/${id}?${query}&formato=`;
  return (
    <div className="export-actions">
      <a href={csvHref} className="button button-secondary">{csvLabel}</a>
      {showOther && process.env.VRAC_DATA_MODE === "synthetic-file" && <details className="export-options">
        <summary className="button button-secondary">Mais formatos</summary>
        <div className="export-menu" aria-label="Exportações do recorte">
          <a href={path + "pdf"}>Relatório PDF</a>
          <a href={path + "zip"}>Pacote ZIP</a>
        </div>
      </details>}
    </div>
  );
}
