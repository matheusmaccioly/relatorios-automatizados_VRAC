import {
  FacultyInputError,
  csvCell,
  parseFacultyFilters,
  prepareFacultyOverview,
  resolveFacultyFilters,
  type FacultyRegisterRow,
  type FilterInput,
} from "./faculty";

const groupFields = ["quadroA", "categoriaA", "quadroB", "categoriaB"] as const;
const qpCadre = "PROF PRINCIPAL";
const unknownCategory = "Não informada";
const labelCategory = (row: FacultyRegisterRow) => row.categoria?.trim() || unknownCategory;
const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "pt-BR"));

export function prepareFacultyComparison(register: readonly FacultyRegisterRow[]) {
  const { faculty, options } = prepareFacultyOverview(register);
  const categories = sorted(faculty.map(labelCategory));
  return { faculty, options, categories, qpAvailable: options.quadros.includes(qpCadre) };
}

type ComparisonSample = ReturnType<typeof prepareFacultyComparison>;

export function facultyComparisonCacheScope(raw: FilterInput, { options, categories, qpAvailable }: ComparisonSample) {
  const filters = resolveFacultyFilters(options, parseFacultyFilters({
    centro: raw.centro, departamento: raw.departamento, situacao: raw.situacao,
  }));
  function selection(field: (typeof groupFields)[number], allowed: string[], defaults: string[] = []) {
    const value = raw[field];
    if (value === undefined) return raw.grupos === "1" ? [] : defaults;
    const chosen = Array.isArray(value) ? value : [value];
    if (chosen.length > 60 || chosen.some((item) => !allowed.includes(item))) {
      throw new FacultyInputError("Um dos grupos contém um quadro ou categoria indisponível.");
    }
    return sorted(chosen);
  }
  const groups = {
    quadroA: selection("quadroA", options.quadros, qpAvailable ? [qpCadre] : []),
    categoriaA: selection("categoriaA", categories),
    quadroB: selection("quadroB", options.quadros),
    categoriaB: selection("categoriaB", categories),
  };
  const scope = { filters, groups };
  return { key: JSON.stringify(scope), scope };
}

export function computeFacultyComparison(register: FacultyRegisterRow[], raw: FilterInput) {
  const sample = prepareFacultyComparison(register);
  return computeFacultyComparisonForScope(sample, facultyComparisonCacheScope(raw, sample).scope);
}

export function computeFacultyComparisonForScope(
  { options, categories, faculty, qpAvailable }: ComparisonSample,
  { filters, groups }: ReturnType<typeof facultyComparisonCacheScope>["scope"],
) {
  const selectionMessage = groupFields.every((field) => groups[field].length === 0)
    ? [
      qpAvailable ? "" : "O quadro PROF PRINCIPAL usado no grupo QP está ausente da amostra.",
      "Selecione um quadro ou categoria funcional em pelo menos um grupo para comparar.",
    ].filter(Boolean).join(" ")
    : null;
  const rows = selectionMessage ? [] : faculty.filter((row) =>
    row.vinculoId?.trim()
    && (!filters.centro || filters.centro === row.centro)
    && (!filters.departamento || filters.departamento === row.departamento)
    && (!filters.situacao || filters.situacao === row.situacao),
  );

  function members(population: typeof rows, cadres: string[], cats: string[]) {
    return new Set(population.filter((row) =>
      (!cadres.length || cadres.includes(row.quadro)) &&
      (!cats.length || cats.includes(labelCategory(row))),
    ).map((row) => row.vinculoId!.trim()));
  }
  function sets(population: typeof rows) {
    return [
      members(population, groups.quadroA, groups.categoriaA),
      members(population, groups.quadroB, groups.categoriaB),
    ] as const;
  }
  const [allA, allB] = sets(rows);
  const direction = [...allA].every((key) => allB.has(key)) ? "A em % de B" :
    [...allB].every((key) => allA.has(key)) ? "B em % de A" : null;

  function stats([a, b]: ReturnType<typeof sets>) {
    const both = [...a].filter((key) => b.has(key)).length;
    const numerator = direction === "A em % de B" ? a.size : b.size;
    const denominator = direction === "A em % de B" ? b.size : a.size;
    return {
      a: a.size,
      b: b.size,
      ambos: both,
      percent: direction && denominator > 0 && numerator === both ? 100 * numerator / denominator : null,
    };
  }
  const table = sorted(rows.map((row) => row.departamento))
    .map((departamento) => ({
      departamento,
      ...stats(sets(rows.filter((row) => row.departamento === departamento))),
    }));
  const query = new URLSearchParams({
    centro: filters.centro, departamento: filters.departamento, situacao: filters.situacao, grupos: "1",
  });
  for (const field of groupFields) {
    for (const value of groups[field]) query.append(field, value);
  }
  return {
    filters, options, groups, categories, table, direction: rows.length ? direction : null,
    total: rows.length ? stats([allA, allB]) : null, query: query.toString(),
    qpAvailable, selectionMessage,
  };
}

export function facultyComparisonCsv(result: ReturnType<typeof computeFacultyComparison>) {
  if (result.selectionMessage) throw new FacultyInputError(result.selectionMessage);
  const lines = [[
    "Departamento", "Grupo A", "Grupo B", "Em ambos", result.direction ?? "Participação (%)",
  ].join(";")];
  for (const row of result.table) {
    lines.push([
      csvCell(row.departamento), row.a, row.b, row.ambos,
      row.percent === null ? "" : row.percent.toFixed(2).replace(".", ","),
    ].join(";"));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
