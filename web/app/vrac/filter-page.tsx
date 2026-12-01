import { FacultyInputError, type FilterInput } from "../../lib/faculty";

type FilterPage<T> = { data: T; error?: string } | { data?: undefined; error?: undefined };

export async function loadFilterPage<T>(load: (raw: FilterInput) => Promise<T>, raw: FilterInput): Promise<FilterPage<T>> {
  try {
    return { data: await load(raw) };
  } catch (error) {
    if (!(error instanceof FacultyInputError)) return {};
    // Use the default options to render the form. Its results are not shown.
    try {
      return { data: await load({}), error: error.message };
    } catch {
      return {};
    }
  }
}

export function submittedValue(raw: FilterInput | undefined, key: string, fallback: string) {
  const value = raw?.[key];
  return typeof value === "string" && value.length <= 120 && !/[\x00-\x1f\x7f]/u.test(value) ? value : fallback;
}

export function FilterCorrection() {
  return (
    <section id="resultados" className="panel message-panel" aria-labelledby="filter-correction" tabIndex={-1}>
      <h2 id="filter-correction">Revise os filtros</h2>
      <p>Ajuste as opções e aplique os filtros para consultar o recorte.</p>
      <a className="back-to-filters" href="#filtros">Editar filtros</a>
    </section>
  );
}
