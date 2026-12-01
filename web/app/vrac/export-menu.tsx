import type { ReactNode } from "react";

export function ExportMenu({ children }: { children: ReactNode }) {
  return (
    <details className="export-options">
      <summary className="button button-secondary">Exportar <span aria-hidden="true">▾</span></summary>
      <div className="export-menu">{children}</div>
    </details>
  );
}
