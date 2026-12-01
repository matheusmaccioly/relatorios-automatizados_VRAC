const filterNames = ["centro", "departamento", "quadro", "situacao"] as const;
type FilterName = (typeof filterNames)[number];
export type FacultyFilters = Record<FilterName, string>;
export type FilterInput = Record<string, string | string[] | undefined>;

export interface FacultyRegisterRow {
  departamento: string;
  quadro: string | null;
  situacao: string | null;
  vinculoId: string | null;
  categoria?: string | null;
}

export interface FacultyOptions {
  centros: string[];
  departamentos: { centro: string; departamento: string }[];
  quadros: string[];
  situacoes: string[];
}

export interface FacultyResultRow {
  centro: string;
  departamento: string;
  quadro: string;
  vinculos: number;
}

export interface FacultyOverview {
  filters: FacultyFilters;
  options: FacultyOptions;
  rows: FacultyResultRow[];
  totalVinculos: number;
  notices: string[];
  byDepartment: [string, number][];
  byCadre: [string, number][];
  byCategory: [string, number][];
  categoryAvailable: boolean;
}

const labels: FacultyFilters = {
  centro: "Centro",
  departamento: "Departamento",
  quadro: "Quadro",
  situacao: "Situação",
};

// Cadastro atual usado no Streamlit em src/vrac/department_hierarchy.py.
const centerByDepartment = new Map([
  ["ADM", "CCS"],
  ["DIR", "CCS"],
  ["ECO", "CCS"],
  ["EDU", "CTCH"],
  ["FIL", "CTCH"],
  ["ELE", "CTC"],
  ["IND", "CTC"],
  ["INF", "CTC"],
]);
const unknownCenter = "Centro não informado";
const excludedCadres = new Set(["ADMINISTRATIVO", "ESTAGIÁRIO", "MONITOR"]);
const collator = new Intl.Collator("pt-BR");

export class FacultyInputError extends Error {}

export function isFacultyCadre(quadro: string | null): boolean {
  const label = quadro?.trim();
  return !!label && !excludedCadres.has(label.toUpperCase());
}

export function parseFacultyFilters(raw: FilterInput): Partial<FacultyFilters> {
  const parsed: Partial<FacultyFilters> = {};
  for (const field of filterNames) {
    const value = raw[field];
    if (value === undefined) continue;
    if (typeof value !== "string" || value.length > 80 || /[\x00-\x1f\x7f]/u.test(value)) {
      throw new FacultyInputError(`Selecione um valor válido para ${labels[field]}.`);
    }
    parsed[field] = value.trim();
  }
  return parsed;
}

export function facultyFilterHref(path: string, filters: FacultyFilters): string {
  return `${path}?${new URLSearchParams(filters)}`;
}

function orderedUnique(values: string[]): string[] {
  return [...new Set(values)].sort(collator.compare);
}

export function resolveFacultyFilters(
  options: FacultyOptions,
  selected: Partial<FacultyFilters>,
): FacultyFilters {
  const filters: FacultyFilters = {
    centro: selected.centro ?? "",
    departamento: selected.departamento ?? "",
    quadro: selected.quadro ?? "",
    situacao: selected.situacao ?? (options.situacoes.includes("ATIVO") ? "ATIVO" : ""),
  };
  const departmentsInScope = options.departamentos
    .filter((row) => !filters.centro || row.centro === filters.centro)
    .map((row) => row.departamento);
  const allowed: Record<FilterName, string[]> = {
    centro: options.centros,
    departamento: departmentsInScope,
    quadro: options.quadros,
    situacao: options.situacoes,
  };
  for (const field of filterNames) {
    if (filters[field] && !allowed[field].includes(filters[field])) {
      throw new FacultyInputError(`Selecione um valor disponível para ${labels[field]}.`);
    }
  }
  return filters;
}

export function prepareFacultyOverview(register: readonly FacultyRegisterRow[]) {
  const faculty = register.flatMap((row) => {
    const quadro = row.quadro?.trim();
    if (!quadro || !isFacultyCadre(quadro)) return [];
    const departamento = row.departamento.trim() || "Não informado";
    const centro = centerByDepartment.get(departamento) ?? unknownCenter;
    const situacao = row.situacao?.trim() || "Não informada";
    return [{ ...row, centro, departamento, quadro, situacao }];
  });

  const options: FacultyOptions = {
    centros: orderedUnique(faculty.map((row) => row.centro)),
    departamentos: orderedUnique(faculty.map((row) => row.departamento)).map((departamento) => ({
      centro: centerByDepartment.get(departamento) ?? unknownCenter,
      departamento,
    })),
    quadros: orderedUnique(faculty.map((row) => row.quadro)),
    situacoes: orderedUnique(faculty.map((row) => row.situacao)),
  };
  return { faculty, options, categoryAvailable: register.some((row) => row.categoria !== undefined) };
}

export function computeFacultyOverview(
  register: readonly FacultyRegisterRow[],
  selected: Partial<FacultyFilters>,
): FacultyOverview {
  const sample = prepareFacultyOverview(register);
  return computeFacultyOverviewForScope(sample, resolveFacultyFilters(sample.options, selected));
}

export function computeFacultyOverviewForScope(
  { faculty, options, categoryAvailable }: ReturnType<typeof prepareFacultyOverview>,
  filters: FacultyFilters,
): FacultyOverview {

  const total = new Set<string>();
  const departmentRows = new Map<string, number>();
  const cadreLinks = new Map<string, Set<string>>();
  const categoryRows = new Map<string, number>();
  const groups = new Map<string, { row: FacultyResultRow; links: Set<string> }>();
  let missingLinks = 0;
  for (const row of faculty) {
    if (!filterNames.every((field) => !filters[field] || filters[field] === row[field])) continue;
    const link = row.vinculoId?.trim();
    if (!link) {
      missingLinks += 1;
      continue;
    }

    total.add(link);
    const { centro, departamento, quadro } = row;
    departmentRows.set(departamento, (departmentRows.get(departamento) ?? 0) + 1);
    const links = cadreLinks.get(quadro) ?? new Set<string>();
    links.add(link);
    cadreLinks.set(quadro, links);
    const category = row.categoria?.trim() || "Não informado";
    categoryRows.set(category, (categoryRows.get(category) ?? 0) + 1);
    const key = JSON.stringify([centro, departamento, quadro]);
    const group = groups.get(key) ?? {
      row: { centro, departamento, quadro, vinculos: 0 },
      links: new Set<string>(),
    };
    group.links.add(link);
    groups.set(key, group);
  }
  const rows = [...groups.values()]
    .map(({ row, links }) => ({ ...row, vinculos: links.size }))
    .sort(
      (a, b) =>
        collator.compare(a.centro, b.centro) ||
        collator.compare(a.departamento, b.departamento) ||
        collator.compare(a.quadro, b.quadro),
    );
  const notices = [];
  if (missingLinks) notices.push(`${missingLinks} registro(s) sem vínculo ficaram fora das contagens.`);
  if (rows.reduce((sum, row) => sum + row.vinculos, 0) > total.size) {
    notices.push("Há vínculos em mais de uma linha da tabela. O total conta cada vínculo uma vez.");
  }
  const byVolume = ([a, x]: [string, number], [b, y]: [string, number]) => y - x || collator.compare(a, b);
  const byDepartment = [...departmentRows].sort(byVolume);
  const byCadre = Array.from(cadreLinks, ([label, links]): [string, number] => [label, links.size]).sort(byVolume);
  const byCategory = [...categoryRows].sort(byVolume);
  return { filters, options, rows, totalVinculos: total.size, notices, byDepartment, byCadre, byCategory, categoryAvailable };
}

export function csvCell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const text = /^\s*[=+\-@]|^[\t\r\n]/u.test(value) ? `'${value}` : value;
  return `"${text.replaceAll('"', '""')}"`;
}

export function facultyCsv(rows: readonly FacultyResultRow[]): string {
  const lines = ["Centro;Departamento;Quadro;Vínculos"];
  for (const row of rows) {
    lines.push([row.centro, row.departamento, row.quadro, row.vinculos].map(csvCell).join(";"));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
