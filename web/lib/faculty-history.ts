import { FacultyInputError, csvCell, parseFacultyFilters, type FilterInput } from "./faculty";

export interface HistoryRow {
  departamento: string;
  competencia: string;
  pessoaId: string | null;
  quadro: string | null;
  categoria: string | null;
  situacao: string | null;
  lote: string | null;
  afastamento: string | null;
}

const cadres = ["PROF PRINCIPAL", "PROF QCI", "PROF QCP", "PROF HORISTA", "PROF EMERITO", "PROF SUPLEMENTAR"];
const validLots = new Set(["3", "4", "7"]);
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/u;
const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "pt-BR"));

export function facultySemester(month: string) {
  return `${month.slice(0, 4)}.${Number(month.slice(5)) <= 7 ? 1 : 2}`;
}

function people(rows: HistoryRow[], cadre?: string) {
  return new Set(rows.filter((row) => !cadre || row.quadro === cadre).map((row) => row.pessoaId)).size;
}

export function prepareFacultyHistory(source: HistoryRow[]) {
  const rows = source.filter((row) => monthPattern.test(row.competencia));
  const departments = sorted(rows.map((row) => row.departamento));
  const coveredPeriods = sorted(rows.map((row) => facultySemester(row.competencia)));
  const periods: string[] = [];
  if (coveredPeriods.length) {
    const periodIndex = (period: string) => Number(period.slice(0, 4)) * 2 + Number(period.at(-1)) - 1;
    for (let i = periodIndex(coveredPeriods[0]); i <= periodIndex(coveredPeriods.at(-1)!); i++) {
      periods.push(`${String(Math.floor(i / 2)).padStart(4, "0")}.${i % 2 + 1}`);
    }
  }
  const categories = sorted(rows.flatMap((row) => row.categoria ? [row.categoria] : []));
  return { rows, options: { departments, cadres, categories, periods } };
}

export function facultyHistoryCacheScope(
  { options: { departments, categories, periods } }: ReturnType<typeof prepareFacultyHistory>, raw: FilterInput,
) {
  const { departamento = "", quadro = "" } = parseFacultyFilters({
    departamento: raw.departamento, quadro: raw.quadro,
  });
  function selected(field: string, options: string[], fallback = "") {
    const value = raw[field] ?? fallback;
    if (typeof value !== "string" || (value !== "" && !options.includes(value))) {
      throw new FacultyInputError("Selecione um recorte disponível para o histórico.");
    }
    return value;
  }
  const inicio = selected("inicio", periods, periods[0]);
  const fim = selected("fim", periods, periods.at(-1));
  const categoria = selected("categoria", categories);
  if (inicio > fim || (departamento && !departments.includes(departamento)) ||
      (quadro && !cadres.includes(quadro))) {
    throw new FacultyInputError("Confira o departamento, o quadro e o intervalo selecionado.");
  }
  const scope = { departamento, quadro, categoria, inicio, fim };
  return { key: JSON.stringify(scope), scope };
}

export function computeFacultyHistory(source: HistoryRow[], raw: FilterInput) {
  const prepared = prepareFacultyHistory(source);
  const { scope } = facultyHistoryCacheScope(prepared, raw);
  return computePreparedFacultyHistory(prepared, scope);
}

export function computePreparedFacultyHistory(
  { rows, options }: ReturnType<typeof prepareFacultyHistory>,
  filters: ReturnType<typeof facultyHistoryCacheScope>["scope"],
) {
  const { departamento, quadro, categoria, inicio, fim } = filters;
  const scoped = rows.filter((row) => !departamento || row.departamento === departamento);
  const observed = new Map<string, HistoryRow[]>();
  for (const row of scoped) {
    const month = observed.get(row.competencia) ?? [];
    month.push(row);
    observed.set(row.competencia, month);
  }
  const eligible = (row: HistoryRow) => row.pessoaId && row.situacao === "A" &&
    validLots.has(row.lote ?? "") && row.afastamento !== "A4" && cadres.includes(row.quadro ?? "") &&
    (!categoria || row.categoria === categoria);
  const reportCadres = quadro ? [quadro] : sorted(scoped.filter((row) => eligible(row) &&
    facultySemester(row.competencia) >= inicio && facultySemester(row.competencia) <= fim)
    .map((row) => row.quadro!));
  const presences = (members: HistoryRow[], covered: boolean) => reportCadres.map((cadre) => covered ? people(members, cadre) : null);
  const table = options.periods.filter((period) => period >= inicio && period <= fim).map((period) => {
    const first = period.endsWith(".1") ? 1 : 8;
    const expected = first === 1 ? 7 : 5;
    const allMembers: HistoryRow[] = [];
    let present = 0;
    const months = Array.from({ length: expected }, (_, i) => {
      const competencia = `${period.slice(0, 4)}-${String(first + i).padStart(2, "0")}`;
      const month = observed.get(competencia);
      const members = month?.filter(eligible) ?? [];
      if (month) {
        present += 1;
        allMembers.push(...members);
      }
      return {
        competencia,
        total: month ? people(members) : null,
        quadro: month && quadro ? people(members, quadro) : null,
        presences: presences(members, !!month),
      };
    });
    return {
      period, months, present, expected,
      total: present ? people(allMembers) : null,
      quadro: present && quadro ? people(allMembers, quadro) : null,
      presences: presences(allMembers, present > 0),
    };
  });
  return { filters, options, table, reportCadres, query: new URLSearchParams(filters).toString() };
}

export function facultyHistoryCsv(result: ReturnType<typeof computeFacultyHistory>) {
  const rows = [["Tipo", "Semestre", "Competência", "Total de pessoas", "Meses presentes", "Meses esperados",
    ...(result.filters.quadro ? [result.filters.quadro] : []),
  ].map(csvCell).join(";")];
  for (const term of result.table) {
    rows.push(["Semestre", term.period, "", term.total, term.present, term.expected,
      ...(result.filters.quadro ? [term.quadro] : []),
    ].map((cell) => cell === null ? "" : csvCell(cell)).join(";"));
    for (const month of term.months) {
      rows.push(["Mês", term.period, month.competencia, month.total, "", "",
        ...(result.filters.quadro ? [month.quadro] : []),
      ].map((cell) => cell === null ? "" : csvCell(cell)).join(";"));
    }
  }
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}
