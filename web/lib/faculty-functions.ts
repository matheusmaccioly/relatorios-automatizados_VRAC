import {
  computeFacultyOverview, csvCell, FacultyInputError, facultyFilterHref, isFacultyCadre,
  parseFacultyFilters, resolveFacultyFilters, type FacultyRegisterRow, type FilterInput,
} from "./faculty";
import { facultySemester } from "./faculty-history";

export interface FunctionsRegisterRow extends FacultyRegisterRow {
  vinculoId: string;
  duplaFuncao: string | null;
}

export interface FunctionEvent {
  vinculoId: string;
  competencia: string;
  distribuicao: string | null;
  gratificacao: string | null;
  papel: string | null;
}

const unknown = "Não informado";
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/u;
const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "pt-BR"));

export function prepareFacultyFunctionsSample(register: FunctionsRegisterRow[], source: FunctionEvent[]) {
  const { options } = computeFacultyOverview(register, {});
  const eligible = register.filter((row) => isFacultyCadre(row.quadro));
  const categories = sorted(eligible.map((row) => row.categoria?.trim() || unknown));
  const validEvents = source.filter((event) => monthPattern.test(event.competencia))
    .map((event) => ({ event, semester: facultySemester(event.competencia) }));
  const periods = sorted(validEvents.map(({ semester }) => semester));
  return { eligible, validEvents, options: { ...options, categories, periods } };
}

type FunctionsSample = ReturnType<typeof prepareFacultyFunctionsSample>;

export function facultyFunctionsCacheScope(raw: FilterInput, { options }: FunctionsSample) {
  const filters = resolveFacultyFilters(options, parseFacultyFilters(raw));
  const { categories, periods } = options;
  function selected(field: string, choices: string[], fallback = "") {
    const value = raw[field] ?? fallback;
    if (typeof value !== "string" || (value !== "" && !choices.includes(value))) {
      throw new FacultyInputError("Selecione um recorte disponível para as gratificações.");
    }
    return value;
  }
  const first = selected("inicio", periods, periods[0]) || periods[0] || "";
  const last = selected("fim", periods, periods.at(-1)) || periods.at(-1) || "";
  const category = selected("categoria", categories);
  if (first > last) throw new FacultyInputError("O semestre inicial deve vir antes do final.");
  const scope = { ...filters, inicio: first, fim: last, categoria: category };
  return { key: JSON.stringify(scope), scope };
}

export function computeFacultyFunctions(register: FunctionsRegisterRow[], source: FunctionEvent[], raw: FilterInput) {
  const sample = prepareFacultyFunctionsSample(register, source);
  return computeFacultyFunctionsForScope(sample, facultyFunctionsCacheScope(raw, sample).scope);
}

export function computeFacultyFunctionsForScope(
  { options, eligible, validEvents }: FunctionsSample, scope: ReturnType<typeof facultyFunctionsCacheScope>["scope"],
) {
  const { inicio: first, fim: last, categoria: category, ...filters } = scope;
  const departments = new Set(options.departamentos
    .filter((row) => !filters.centro || filters.centro === row.centro)
    .map((row) => row.departamento));
  const members = new Map<string, FunctionsRegisterRow>();
  for (const row of eligible) {
    const department = row.departamento.trim() || unknown;
    if (!departments.has(department) ||
        (filters.departamento && filters.departamento !== department) ||
        (filters.quadro && filters.quadro !== row.quadro?.trim()) ||
        (filters.situacao && filters.situacao !== (row.situacao?.trim() || "Não informada")) ||
        (category && category !== (row.categoria?.trim() || unknown))) continue;
    members.set(row.vinculoId, row);
  }
  const counts = new Map<string, number>();
  const events = validEvents.flatMap(({ event, semester }) => {
    const member = members.get(event.vinculoId);
    if (!member || semester < first || semester > last) return [];
    counts.set(event.vinculoId, (counts.get(event.vinculoId) ?? 0) + 1);
    return [{
      ...event,
      departamento: member.departamento.trim() || unknown,
      quadro: member.quadro?.trim() || unknown,
    }];
  }).sort((a, b) => a.competencia.localeCompare(b.competencia) || a.vinculoId.localeCompare(b.vinculoId));
  const comparison = [...members.values()].map((member) => ({
    vinculoId: member.vinculoId,
    departamento: member.departamento.trim() || unknown,
    quadro: member.quadro?.trim() || unknown,
    dupla: member.duplaFuncao?.trim() || unknown,
    registros: counts.get(member.vinculoId) ?? 0,
  })).sort((a, b) => a.departamento.localeCompare(b.departamento) || a.vinculoId.localeCompare(b.vinculoId));

  function groups(key: (event: (typeof events)[number]) => string, chronological = false, population = events) {
    const grouped = new Map<string, { ids: Set<string>; registros: number }>();
    for (const event of population) {
      const label = key(event);
      const group = grouped.get(label) ?? { ids: new Set<string>(), registros: 0 };
      group.ids.add(event.vinculoId);
      group.registros += 1;
      grouped.set(label, group);
    }
    return [...grouped].map(([label, group]) => ({ label, vinculos: group.ids.size, registros: group.registros }))
      .sort((a, b) => (chronological ? 0 : b.vinculos - a.vinculos) || a.label.localeCompare(b.label, "pt-BR"));
  }
  const hasRegister = members.size > 0;
  const totals = {
    dupla: hasRegister ? comparison.filter(({ dupla }) => dupla === "S" || dupla === "Sim").length : null,
    vinculos: hasRegister ? counts.size : null,
    registros: hasRegister ? events.length : null,
  };
  const params = new URLSearchParams({ inicio: first, fim: last, categoria: category });
  return {
    filters: scope,
    options,
    totals, events, comparison,
    byCadre: sorted(events.map((event) => event.quadro)).map((quadro) => {
      const population = events.filter((event) => event.quadro === quadro);
      return { quadro, functions: groups((event) => event.gratificacao || unknown, false, population),
        months: groups((event) => event.competencia, true, population) };
    }),
    summary: [
      { title: "Por gratificação", rows: groups((event) => event.gratificacao || unknown) },
      { title: "Por departamento de alocação", rows: groups((event) => event.departamento) },
      { title: "Por competência", rows: groups((event) => event.competencia, true) },
      { title: "Por quadro", rows: groups((event) => event.quadro) },
    ],
    csvHref: `${facultyFilterHref("/vrac/api/docentes/gratificacoes", filters)}&${params}`,
  };
}

export function facultyFunctionsCsv(
  result: ReturnType<typeof computeFacultyFunctions>,
  type: "resumo" | "eventos" | "comparacao",
) {
  const rows: (string | number | null)[][] = [];
  if (type === "eventos") {
    rows.push(["Competência", "Vínculo fictício", "Departamento de alocação", "Departamento de distribuição", "Quadro", "Gratificação", "Papel"]);
    for (const row of result.events) {
      rows.push([row.competencia, row.vinculoId, row.departamento, row.distribuicao, row.quadro, row.gratificacao, row.papel]);
    }
  } else if (type === "comparacao") {
    rows.push(["Vínculo fictício", "Departamento de alocação", "Quadro", "Dupla função no cadastro atual", "Registros de gratificação"]);
    for (const row of result.comparison) rows.push([row.vinculoId, row.departamento, row.quadro, row.dupla, row.registros]);
  } else {
    rows.push(["Análise", "Recorte", "Vínculos", "Registros"],
      ["Total", "Gratificações", result.totals.vinculos, result.totals.registros],
      ["Cadastro atual", "Dupla função", result.totals.dupla, null]);
    for (const { title, rows: counts } of result.summary) {
      for (const row of counts) rows.push([title, row.label, row.vinculos, row.registros]);
    }
  }
  return `\uFEFF${rows.map((row) => row.map((cell) => cell === null ? "" : csvCell(cell)).join(";")).join("\r\n")}\r\n`;
}
