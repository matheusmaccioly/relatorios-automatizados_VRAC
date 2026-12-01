export function AppliedFilters({ filters }: { filters: [string, string][] }) {
  const active = filters.filter(([, value]) => value);
  return (
    <details className="applied-scope" open>
      <summary>Filtros aplicados</summary>
      {active.length ? (
        <dl>{active.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}</dl>
      ) : <p>Todos os registros disponíveis.</p>}
    </details>
  );
}
