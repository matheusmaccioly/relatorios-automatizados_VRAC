import { FacultyInputError, type FilterInput } from "./faculty";

export type Cell = string | number | null;
export interface AnalysisTable { id: string; title: string; headers: string[]; rows: Cell[][] }
export interface AnalysisReport {
  id: string;
  title: string;
  context?: string;
  metrics: { label: string; value: Cell; unit?: string }[];
  notes: string[];
  tables: AnalysisTable[];
  chartTables?: AnalysisTable[];
}

export interface StudentHistory {
  id: string | null; periodo: string; ingresso: string; situacao: string; departamento: string; centro: string;
  curso: string; nomeCurso: string; habilitacao: string; nomeHabilitacao: string; turno: string; nivel: string; tipoIngresso: string;
}
export interface Scholarship {
  id: string | null; competencia: string; setor: string | null; grupo: string | null; tipo: string | null;
  percentual: number | null;
}
export interface StudentSample {
  cadastro: { id: string; ingresso: string | null }[];
  historico: StudentHistory[];
  bolsas: Scholarship[];
}

const academicFields = ["centro", "departamento", "curso", "habilitacao", "turno", "nivel", "tipoIngresso"] as const;
type AcademicField = typeof academicFields[number];
const unknown = "Não informado";
const ascending = (a: string, b: string) => a.localeCompare(b, "pt-BR");
const distinct = (values: Iterable<string>) => [...new Set(values)].sort(ascending);
export const semesterLabel = (period: string) => `${period.slice(0, 4)}.${period.slice(4)}`;

export function semesterRange(start: string, end: string): string[] {
  const toIndex = (period: string) => Number(period.slice(0, 4)) * 2 + Number(period[4]) - 1;
  const first = toIndex(start);
  return Array.from({ length: toIndex(end) - first + 1 }, (_, offset) => {
    const index = first + offset;
    return `${String(Math.floor(index / 2)).padStart(4, "0")}${index % 2 + 1}`;
  });
}

const blank = (value: string | null) => value || unknown;
const normalized = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase();
const isEnrollment = (row: StudentHistory) => row.situacao === "MT" || row.situacao === "MC";
export const semesterOf = (month: string) => `${month.slice(0, 4)}${Number(month.slice(5)) <= 6 ? 1 : 2}`;
const bands = [[100, 100], [91, 99], [81, 90], [71, 80], [61, 70], [51, 60], [50, 50],
  [41, 49], [31, 40], [21, 30], [11, 20], [1, 10], [0, 0]];

type Choice = { value: string; label: string };
export interface AnalysisFilter { key: string; label: string; choices: Choice[]; value: string; all?: boolean }
const academicLabels: Record<AcademicField, string> = {
  centro: "Centro", departamento: "Departamento", curso: "Curso / programa", habilitacao: "Habilitação",
  turno: "Turno", nivel: "Nível", tipoIngresso: "Forma de ingresso",
};
const levels = new Map([["1", "Graduação"], ["2", "Mestrado"], ["3", "Doutorado"], ["4", "Aluno Extraordinário"]]);
const shifts = new Map([["D", "Diurno"], ["N", "Noturno"], ["I", "Integral"]]);

export function choose(raw: FilterInput, field: string, choices: Choice[], fallback = "", all = true) {
  const value = raw[field] ?? fallback;
  if (typeof value !== "string" || (!all || value !== "") && !choices.some((choice) => choice.value === value)) {
    throw new FacultyInputError("Selecione um recorte disponível na fonte fictícia.");
  }
  return value;
}
const simple = (values: Iterable<string>): Choice[] => distinct(values).map((value) => ({ value, label: value }));
const periodsFrom = (values: Iterable<string>) => simple(values).map(({ value }) => ({ value, label: semesterLabel(value) }));

function academicChoices(data: StudentSample, savedDefault = false) {
  return academicFields.map((key) => {
    const lastByValue = new Map<string, StudentHistory>();
    for (const row of data.historico) lastByValue.set(row[key] || "sem-valor", row);
    const choices = [...lastByValue].sort(([a], [b]) => ascending(a, b)).map(([value, row]) => ({
      value,
      label: !row[key] ? unknown : key === "curso" ? `${row.curso} · ${row.nomeCurso}`
        : key === "habilitacao" ? `${row.habilitacao} · ${row.nomeHabilitacao}`
        : key === "nivel" ? levels.get(row.nivel) ?? row.nivel
        : key === "turno" ? shifts.get(row.turno) ?? row.turno : row[key],
    }));
    if (savedDefault && (key === "nivel" || key === "curso")) {
      choices.unshift({ value: "padrao", label: key === "nivel" ? "Sem Mestrado e Doutorado" : "Cursos principais" });
    }
    return { key, label: academicLabels[key], choices,
      fallback: savedDefault && (key === "nivel" || key === "curso") ? "padrao" : "" };
  });
}

function selectAcademicFilters(definitions: ReturnType<typeof academicChoices>, raw: FilterInput): AnalysisFilter[] {
  return definitions.map(({ key, label, choices, fallback }) =>
    ({ key, label, choices, value: choose(raw, key, choices, fallback), all: true }));
}

function academicScope(data: StudentSample, filters: AnalysisFilter[]) {
  const active = filters.filter(({ value }) => value);
  const history = data.historico.filter((row) =>
    active.every(({ key, value }) => {
      if (value !== "padrao") return (row[key as AcademicField] || "sem-valor") === value;
      if (key === "nivel") return row.nivel !== "2" && row.nivel !== "3";
      return !!row.curso && normalized(row.nomeCurso) !== "DOMINIO ADICIONAL";
    }));
  const registered = new Map<string, string | null>();
  for (const row of data.cadastro) {
    const previous = registered.get(row.id);
    if (!previous || (row.ingresso && row.ingresso < previous)) registered.set(row.id, row.ingresso);
  }
  function isEligibleEnrollment(row: StudentHistory): row is StudentHistory & { id: string } {
    if (!row.id || !isEnrollment(row)) return false;
    const entry = registered.get(row.id);
    return entry !== undefined && (!entry || entry <= row.periodo);
  }
  return { history, isEligibleEnrollment };
}

export function prepareStudentGeneralFilters(data: StudentSample) {
  const observedPeriods = distinct(data.historico.map((row) => row.periodo));
  const oldest = observedPeriods[0];
  const newest = observedPeriods.at(-1);
  const periods = oldest && newest
    ? semesterRange(oldest, newest).map((value) => ({ value, label: semesterLabel(value) }))
    : [];
  return { academic: academicChoices(data, true), periods };
}

export function selectStudentGeneralScope({ academic, periods }: ReturnType<typeof prepareStudentGeneralFilters>, raw: FilterInput) {
  const academicFilters = selectAcademicFilters(academic, raw);
  const first = choose(raw, "inicio", periods, periods[0]?.value, !periods.length);
  const last = choose(raw, "fim", periods, periods.at(-1)?.value, !periods.length);
  if (first > last) throw new FacultyInputError("O semestre inicial deve vir antes do final.");
  const filters = [...academicFilters, { key: "inicio", label: "Semestre inicial", choices: periods, value: first },
    { key: "fim", label: "Semestre final", choices: periods, value: last }];
  return { academicFilters, filters, periods, first, last };
}

export function computeStudents(data: StudentSample, raw: FilterInput) {
  return computeStudentSeries(data, selectStudentGeneralScope(prepareStudentGeneralFilters(data), raw));
}

export function computeStudentSeries(
  data: StudentSample, { academicFilters, filters, periods, first, last }: ReturnType<typeof selectStudentGeneralScope>,
) {
  const { history, isEligibleEnrollment } = academicScope(data, academicFilters);
  const axis = periods.map(({ value }) => value).filter((period) => period >= first && period <= last);
  const knownScholarships = new Map<string, Set<string>>();
  for (const movement of data.bolsas) {
    const period = semesterOf(movement.competencia);
    const ids = knownScholarships.get(period) ?? new Set<string>();
    if (movement.id) ids.add(movement.id);
    knownScholarships.set(period, ids);
  }
  const byCourse = new Map<string, StudentHistory[]>();
  for (const row of history) {
    const course = byCourse.get(row.curso) ?? [];
    course.push(row);
    byCourse.set(row.curso, course);
  }

  function countByPeriod(rows: StudentHistory[]): Cell[][] {
    const terms = new Map(axis.map((period) => [period, {
      observed: false, enrolled: new Set<string>(), entrants: new Set<string>(),
    }]));
    for (const row of rows) {
      const term = terms.get(row.periodo);
      if (term) {
        term.observed = true;
        if (isEligibleEnrollment(row)) term.enrolled.add(row.id);
      }
      if (!row.id) continue;
      const entryTerm = terms.get(row.ingresso);
      if (entryTerm && (row.periodo === row.ingresso || normalized(row.tipoIngresso) === "DUPLA DIPLOMACAO")) {
        entryTerm.entrants.add(row.id);
      }
    }

    return [...terms].map(([period, { observed, enrolled, entrants }]) => {
      const scholarships = knownScholarships.get(period);
      let recipients = 0;
      if (scholarships) {
        for (const id of enrolled) {
          if (scholarships.has(id)) recipients += 1;
        }
      }
      return [semesterLabel(period), observed ? enrolled.size : null,
        observed && scholarships ? recipients : null,
        null, // Formados depende da validação do cadastro de referência e do código FO.
        observed || entrants.size ? entrants.size : null];
    });
  }
  const headers = ["Semestre", "Matriculados (MT/MC)", "Bolsistas", "Formados", "Ingressantes"];
  const rows = countByPeriod(history);
  const report: AnalysisReport = {
    id: "alunos", title: "Análise Geral de Alunos", metrics: [],
    notes: [
      "Unidade: matrículas acadêmicas distintas. As contagens de cursos podem se sobrepor.",
      ...(rows.some((row) => row[1] === null)
        ? ["Semestres sem registros no recorte mostram “Sem dados” para matriculados. A variação exige totais de matriculados em semestres consecutivos."]
        : []),
      "Bolsistas contam uma vez por matrícula no semestre com movimentos. Os demais semestres ficam sem cobertura de bolsas.",
      "Formados sem cobertura. A fonte do cadastro e o tratamento do código FO aguardam confirmação.",
    ],
    tables: [
      { id: "semestral", title: "Séries semestrais", headers, rows },
      { id: "cursos", title: "Séries por curso", headers: ["Curso", ...headers],
        rows: [...byCourse].sort(([a], [b]) => ascending(a, b)).flatMap(([course, local]) =>
          countByPeriod(local).map((row) => [`${course} · ${local[0].nomeCurso}`, ...row])) },
      { id: "variacao", title: "Variação de matriculados", headers: ["De", "Até", "Diferença", "Variação (%)"],
        rows: rows.slice(1).map((row, index) => {
          const previous = rows[index];
          const a = previous[1];
          const b = row[1];
          return [previous[0], row[0], typeof a === "number" && typeof b === "number" ? b - a : null,
            typeof a === "number" && a > 0 && typeof b === "number" ? 100 * (b - a) / a : null];
        }) },
    ],
  };
  return { filters, report };
}

function scholarshipMovementChoices(term: Scholarship[]) {
  return [
    { key: "competencia", label: "Competência", choices: simple(term.map((row) => row.competencia)) },
    { key: "setor", label: "Setor", choices: simple(term.map((row) => blank(row.setor))) },
    { key: "tipo", label: "Tipo de bolsa", choices: simple(term.map((row) => blank(row.tipo))) },
  ] as const;
}

const emptyScholarshipTerm = { movements: [], fields: scholarshipMovementChoices([]) };

export function prepareScholarshipFilters(data: StudentSample) {
  const bySemester = new Map<string, Scholarship[]>();
  for (const movement of data.bolsas) {
    const semester = semesterOf(movement.competencia);
    const movements = bySemester.get(semester) ?? [];
    movements.push(movement);
    bySemester.set(semester, movements);
  }
  const terms = new Map([...bySemester].map(([semester, movements]) =>
    [semester, { movements, fields: scholarshipMovementChoices(movements) }]));
  return { academic: academicChoices(data), periods: periodsFrom(data.historico.map((row) => row.periodo)), terms };
}

export function selectScholarshipScope(
  { academic, periods, terms }: ReturnType<typeof prepareScholarshipFilters>, raw: FilterInput,
) {
  const academicFilters = selectAcademicFilters(academic, raw);
  const period = choose(raw, "semestre", periods, periods.at(-1)?.value, !periods.length);
  const { movements: term, fields } = terms.get(period) ?? emptyScholarshipTerm;
  const movementFilters = fields.map((field) => ({ ...field, value: choose(raw, field.key, field.choices), all: true }));
  const filters = [...academicFilters, { key: "semestre", label: "Semestre", choices: periods, value: period }, ...movementFilters];
  return { filters, academicFilters, movementFilters, period, term };
}

export function computeScholarships(data: StudentSample, raw: FilterInput) {
  return computeScholarshipsForScope(data, selectScholarshipScope(prepareScholarshipFilters(data), raw));
}

export function computeScholarshipsForScope(
  data: StudentSample, { filters, academicFilters, movementFilters, period, term }: ReturnType<typeof selectScholarshipScope>,
) {
  const { history, isEligibleEnrollment } = academicScope(data, academicFilters);
  const eligible = new Set<string>();
  for (const row of history) {
    if (row.periodo === period && isEligibleEnrollment(row)) eligible.add(row.id);
  }
  const movements = term.filter((row) => row.id && eligible.has(row.id) &&
    movementFilters.every(({ key, value }) => !value || blank(row[key]) === value));
  const recipients = new Set(movements.map((row) => row.id)).size;
  const covered = term.length > 0 && eligible.size > 0;
  const monthStart = period.endsWith("1") ? 1 : 7;
  const missing = period ? Array.from({ length: 6 }, (_, i) =>
    `${period.slice(0, 4)}-${String(monthStart + i).padStart(2, "0")}`).filter((month) =>
    !term.some((movement) => movement.competencia === month)) : [];
  function by(id: string, title: string, label: (row: Scholarship) => string, dimensional = false): AnalysisTable {
    const entries = new Map<string, number>();
    for (const row of movements) {
      const name = label(row);
      entries.set(name, (entries.get(name) ?? 0) + 1);
    }
    return { id, title, headers: [dimensional ? "Grupo e tipo" : "Recorte", "Movimentos"],
      rows: [...entries].sort(([a], [b]) => ascending(a, b)) };
  }
  const report: AnalysisReport = {
    id: "bolsas", title: "Análise Corrente de Bolsas", notes: [
      "O total de matrículas segue o recorte acadêmico do semestre. Competência, setor e tipo afetam somente o numerador.",
      "Uma matrícula pode ter mais de um movimento de bolsa.",
      "Uma matrícula em mais de uma categoria de curso ou ingresso pode aparecer em cada uma delas no gráfico.",
      ...(missing.length ? [`Sem cobertura no extrato: ${missing.join(", ")}.`] : []),
    ],
    metrics: [
      { label: "Total de matrículas", value: eligible.size },
      { label: "Matrículas com bolsa", value: covered ? recipients : null },
      { label: "Movimentos de bolsa", value: covered ? movements.length : null },
      { label: "% de matrículas com bolsa", value: covered ? 100 * recipients / eligible.size : null },
    ],
    tables: [
      { id: "proporcao", title: "Matrículas com bolsa no recorte",
        headers: ["Recorte", "Com movimento", "Sem movimento"], rows: covered ? [["Matrículas", recipients, eligible.size - recipients]] : [] },
      { id: "percentual", title: "Movimentos por faixa de percentual", headers: ["Faixa", "Movimentos"], rows: covered ? [
        ...bands.map(([low, high]): Cell[] => [
          low === high ? `${low}%` : `${low}% a ${high}%`,
          movements.filter((row) => row.percentual !== null && row.percentual >= low && row.percentual <= high).length,
        ]),
        ["Outro", movements.filter((row) => row.percentual !== null &&
          !bands.some(([low, high]) => row.percentual! >= low && row.percentual! <= high)).length],
        [unknown, movements.filter((row) => row.percentual === null).length],
      ] : [] },
      by("grupo", "Movimentos por grupo e tipo", (row) => `${blank(row.grupo)} · ${blank(row.tipo)}`, true),
      by("mes", "Movimentos por competência", (row) => row.competencia),
      { id: "academico", title: "Bolsa por curso e forma de ingresso",
        headers: ["Curso", "Forma de ingresso", "Matrículas", "Com movimento", "Movimentos"],
        rows: groupByEntry(history.filter((row) => row.periodo === period && row.id && eligible.has(row.id) && isEnrollment(row)), movements, covered) },
    ],
  };
  return { filters, report };
}

function groupByEntry(rows: StudentHistory[], movements: Scholarship[], covered: boolean): Cell[][] {
  const groups = new Map<string, { course: string; entry: string; ids: Set<string> }>();
  for (const row of rows) {
    const key = JSON.stringify([row.curso, row.nomeCurso, row.tipoIngresso]);
    const group = groups.get(key) ?? { course: `${row.curso} · ${row.nomeCurso}`, entry: row.tipoIngresso, ids: new Set<string>() };
    group.ids.add(row.id!);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => ascending(a.course, b.course) || ascending(a.entry, b.entry)).map((group) => {
    const events = movements.filter((row) => row.id && group.ids.has(row.id));
    return [group.course, group.entry, group.ids.size, covered ? new Set(events.map((row) => row.id)).size : null,
      covered ? events.length : null];
  });
}
