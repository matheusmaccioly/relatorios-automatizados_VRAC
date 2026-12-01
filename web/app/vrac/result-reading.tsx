import type { ReactNode } from "react";
import { AppliedFilters } from "./applied-filters";

export function ResultHeader({ title, id, filters, actions }: {
  title: string;
  id: string;
  filters: [string, string][];
  actions?: ReactNode;
}) {
  return (
    <header className="result-context">
      <div className="results-heading">
        <h2 id={id}>{title}</h2>
        <a className="back-to-filters" href="#filtros">Editar filtros</a>
        {actions}
      </div>
      <AppliedFilters filters={filters} />
    </header>
  );
}

export function ResultNav({ items }: { items: readonly (readonly [id: string, label: string])[] }) {
  if (!items.length) return null;
  return (
    <nav className="result-nav" aria-label="Nesta análise">
      {items.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
    </nav>
  );
}

export function ResultSection({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <section className="result-section" id={id} aria-label={label} tabIndex={-1}>{children}</section>;
}

export function ResultMetrics({ items, className }: {
  items: { label: string; value: ReactNode; detail?: string }[];
  className?: string;
}) {
  if (!items.length) return null;
  return (
    <dl className={className ? `analysis-metrics ${className}` : "analysis-metrics"}>
      {items.map(({ label, value, detail }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          {detail && <dd className="result-metric-detail">{detail}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function ResultNotes({ label = "Critérios e cobertura", notes }: { label?: string; notes: string[] }) {
  if (!notes.length) return null;
  return (
    <details className="result-criteria">
      <summary>{label}</summary>
      <ul>{notes.map((note) => <li key={note}>{note}</li>)}</ul>
    </details>
  );
}

export function ResultNotice({ children }: { children: ReactNode }) {
  return <p className="result-notice">{children}</p>;
}
