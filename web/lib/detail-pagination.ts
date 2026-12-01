import type { FilterInput } from "./faculty";

const pageSize = 25;

function pageNumber(value: FilterInput[string]) {
  if (typeof value !== "string" || !/^[1-9]\d{0,15}$/u.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

export interface DetailPage {
  parameter: string;
  anchor: string;
  requested: boolean;
  current: number;
  totalPages: number;
  totalRows: number;
  firstRow: number;
  lastRow: number;
}

export function paginateDetail<Row>(rows: readonly Row[], key: string, raw: FilterInput): DetailPage & { rows: Row[] } {
  const parameter = `pagina-${key}`;
  const requested = pageNumber(raw[parameter]);
  const totalRows = rows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const current = Math.min(requested ?? 1, totalPages);
  const offset = (current - 1) * pageSize;
  const lastRow = Math.min(offset + pageSize, totalRows);
  return {
    parameter, anchor: `tabela-${key}`, requested: requested !== null,
    current, totalPages, totalRows, firstRow: totalRows ? offset + 1 : 0, lastRow,
    rows: rows.slice(offset, lastRow),
  };
}

export function detailPageHref(path: string, query: string, raw: FilterInput, table: DetailPage, page: number) {
  const params = new URLSearchParams(query);
  for (const [name, value] of Object.entries(raw)) {
    if (!/^pagina-[a-z0-9-]+$/u.test(name)) continue;
    const number = pageNumber(value);
    if (number !== null) params.set(name, String(number));
  }
  params.set(table.parameter, String(page));
  return `${path}?${params}#${table.anchor}`;
}
