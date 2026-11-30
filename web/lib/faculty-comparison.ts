import {
  FacultyInputError,
  computeFacultyOverview,
  csvCell,
  isFacultyCadre,
  parseFacultyFilters,
  type FacultyRegisterRow,
  type FilterInput,
} from "./faculty";

const groupFields = ["quadroA", "categoriaA", "quadroB", "categoriaB"] as const;
const qpCadre = "PROF PRINCIPAL";
const unknownCategory = "Não informada";
const labelCategory = (row: FacultyRegisterRow) => row.categoria?.trim() || unknownCategory;
const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "pt-BR"));

export function computeFacultyComparison(register: FacultyRegisterRow[], raw: FilterInput) {
  const { filters, options } = computeFacultyOverview(register, parseFacultyFilters({ ...raw, quadro: undefined }));
  const departments = new Set(options.departamentos
    .filter(({ centro, departamento }) =>
      (!filters.centro || filters.centro === centro) &&
      (!filters.departamento || filters.departamento === departamento),
    )
    .map(({ departamento }) => departamento));
  const rows = register.filter((r) => r.vinculoId?.trim() && isFacultyCadre(r.quadro) &&
    departments.has(r.departamento.trim() || "Não informado") &&
    (!filters.situacao || filters.situacao === (r.situacao?.trim() || "Não informada")));
  const categories = sorted(register.filter((r) => isFacultyCadre(r.quadro)).map(labelCategory));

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
    quadroA: selection("quadroA", options.quadros, options.quadros.includes(qpCadre) ? [qpCadre] : []),
    categoriaA: selection("categoriaA", categories),
    quadroB: selection("quadroB", options.quadros),
    categoriaB: selection("categoriaB", categories),
  };
  function members(population: FacultyRegisterRow[], cadres: string[], cats: string[]) {
    return new Set(population.filter((row) =>
      (!cadres.length || cadres.includes(row.quadro!.trim())) &&
      (!cats.length || cats.includes(labelCategory(row))),
    ).map((row) => row.vinculoId!.trim()));
  }
  function sets(population: FacultyRegisterRow[]) {
    return [
      members(population, groups.quadroA, groups.categoriaA),
      members(population, groups.quadroB, groups.categoriaB),
    ] as const;
  }
  const [allA, allB] = sets(rows);
  const direction = [...allA].every((key) => allB.has(key)) ? "A em % de B" :
    [...allB].every((key) => allA.has(key)) ? "B em % de A" : null;

  function stats([a, b]: ReturnType<typeof sets>) {
    const denominator = direction === "A em % de B" ? b.size : a.size;
    return {
      a: a.size,
      b: b.size,
      ambos: [...a].filter((key) => b.has(key)).length,
      percent: !direction || !denominator ? null :
        100 * (direction === "A em % de B" ? a.size : b.size) / denominator,
    };
  }
  const table = sorted(rows.map((row) => row.departamento.trim() || "Não informado"))
    .map((departamento) => ({
      departamento,
      ...stats(sets(rows.filter((row) => (row.departamento.trim() || "Não informado") === departamento))),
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
    qpAvailable: options.quadros.includes(qpCadre),
  };
}

export function facultyComparisonCsv(result: ReturnType<typeof computeFacultyComparison>) {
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
