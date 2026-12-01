import { detailPageHref, type DetailPage } from "../../lib/detail-pagination";
import type { FilterInput } from "../../lib/faculty";

const number = new Intl.NumberFormat("pt-BR");

export function DetailPagination({ page, path, query, raw, label }: {
  page: DetailPage; path: string; query: string; raw: FilterInput; label: string;
}) {
  if (page.totalPages < 2) return null;
  const stats = `${number.format(page.firstRow)}–${number.format(page.lastRow)} de ${number.format(page.totalRows)} registros`;
  const current = `Página ${number.format(page.current)} de ${number.format(page.totalPages)}`;
  const button = "button button-secondary";
  return (
    <nav className="detail-pagination" aria-label={`Páginas de ${label}`}>
      <span>{stats}</span>
      <div className="detail-pagination-controls">
        {page.current > 1
          ? <a className={button} href={detailPageHref(path, query, raw, page, page.current - 1)}>Anterior</a>
          : <span className={button} role="link" aria-disabled="true">Anterior</span>}
        <span>{current}</span>
        {page.current < page.totalPages
          ? <a className={button} href={detailPageHref(path, query, raw, page, page.current + 1)}>Próxima</a>
          : <span className={button} role="link" aria-disabled="true">Próxima</span>}
      </div>
    </nav>
  );
}
