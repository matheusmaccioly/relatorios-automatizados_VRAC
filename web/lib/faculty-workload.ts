import {
  FacultyInputError, computeFacultyOverview, csvCell, facultyFilterHref, isFacultyCadre, parseFacultyFilters,
  type FacultyRegisterRow, type FilterInput,
} from "./faculty";

export interface WorkloadRow {
  vinculoId: string;
  semestre: string;
  quadro: string | null;
  horasReais: number | null;
  chContratada: number | null;
}

export interface TeachingAllocation {
  vinculoId: string;
  semestre: string;
  oferta: string;
  disciplina: string;
  nome: string | null;
  turma: string;
  nivel: string;
  creditos: number;
  chNaDisciplina: number | null;
  vagasOcupadas: number | null;
}

const unknown = "Não informado";
const semesterFormat = /^\d{4}\.[12]$/u;
const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => a.localeCompare(b, "pt-BR"));

// Ordem de leitura dos indicadores em src/vrac/indicators.py.
const indicatorRank = new Map([
  "Abaixo do necessário", "Dentro do esperado", "Acima do necessário",
  "Muito acima (verificar coord./múltiplas turmas)", "Sem alocação (CH = 0)",
  "Sem CH (em branco)", "Sem regra definida", "Resultados distintos",
].map((label, index) => [label, index]));

export function workloadIndicator(hours: number | null, cadre: string | null) {
  if (hours === null) return "Sem CH (em branco)";
  if (hours === 0) return "Sem alocação (CH = 0)";
  const thresholds = new Map([
    ["PRINCIPAL", [7, 44]],
    ["COMPLEMENTAR TEMPO INTEGRAL", [16, 20]],
    ["COMPLEMENTAR TEMPO PARCIAL", [12, 15]],
  ]);
  const limits = thresholds.get(cadre?.trim().toUpperCase() ?? "");
  if (!limits) return "Sem regra definida";
  if (cadre?.trim().toUpperCase() !== "PRINCIPAL" && hours > 30) {
    return "Muito acima (verificar coord./múltiplas turmas)";
  }
  if (hours < limits[0]) return "Abaixo do necessário";
  if (hours > limits[1]) return "Acima do necessário";
  return "Dentro do esperado";
}

function sumKnown(values: (number | null)[]) {
  const known = values.filter((value) => value !== null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
}

type AllocationKey = Pick<TeachingAllocation, "vinculoId" | "semestre">;

function workloadPeriods(source: readonly WorkloadRow[], allocations: readonly AllocationKey[]) {
  const availablePeriods = new Set<string>();
  for (const records of [source, allocations]) {
    for (const { semestre } of records) {
      if (semesterFormat.test(semestre)) availablePeriods.add(semestre);
    }
  }
  return sorted(availablePeriods);
}

export function facultyWorkloadDefaults(
  register: FacultyRegisterRow[], source: WorkloadRow[], allocations: readonly AllocationKey[],
) {
  return {
    situacao: computeFacultyOverview(register, {}).filters.situacao,
    semestre: workloadPeriods(source, allocations).at(-1) ?? "",
  };
}

export function facultyWorkloadCacheScope(raw: FilterInput, defaults: ReturnType<typeof facultyWorkloadDefaults>) {
  const { centro = "", departamento = "", situacao = defaults.situacao } = parseFacultyFilters({
    centro: raw.centro, departamento: raw.departamento, situacao: raw.situacao,
  });
  const scope = {
    centro, departamento, situacao, quadro: raw.quadro ?? "", categoria: raw.categoria ?? "",
    semestre: raw.semestre || defaults.semestre,
  };
  return { key: JSON.stringify(scope), scope };
}

function resolveWorkloadScope(
  register: FacultyRegisterRow[], source: WorkloadRow[], allocations: readonly AllocationKey[], raw: FilterInput,
) {
  const { filters, options } = computeFacultyOverview(register, parseFacultyFilters({ ...raw, quadro: undefined }));
  const records = source.filter((row) => semesterFormat.test(row.semestre));
  const periods = workloadPeriods(records, allocations);
  const cadres = sorted([...options.quadros, ...records.map((row) => row.quadro?.trim() || unknown)]);
  const categories = sorted(register.map((row) => row.categoria?.trim() || unknown));
  function selected(field: string, choices: string[], fallback = "") {
    const input = raw[field] ?? fallback;
    if (typeof input !== "string" || (input !== "" && !choices.includes(input))) {
      throw new FacultyInputError("Selecione um recorte disponível para a carga horária.");
    }
    return input;
  }
  const semester = selected("semestre", periods, periods.at(-1)) || periods.at(-1) || "";
  const cadre = selected("quadro", cadres);
  const category = selected("categoria", categories);
  const departments = new Set(options.departamentos
    .filter((row) => !filters.centro || row.centro === filters.centro).map((row) => row.departamento));
  const members = new Map<string, FacultyRegisterRow>();
  for (const row of register) {
    const id = row.vinculoId?.trim();
    const department = row.departamento.trim() || unknown;
    if (!id || !isFacultyCadre(row.quadro) || !departments.has(department) ||
        (filters.departamento && department !== filters.departamento) ||
        (filters.situacao && (row.situacao?.trim() || "Não informada") !== filters.situacao) ||
        (category && (row.categoria?.trim() || unknown) !== category)) continue;
    members.set(id, row);
  }

  const grouped = new Map<string, WorkloadRow[]>();
  for (const row of records) {
    if (row.semestre !== semester || !members.has(row.vinculoId)) continue;
    const rows = grouped.get(row.vinculoId) ?? [];
    rows.push(row);
    grouped.set(row.vinculoId, rows);
  }

  const scoped = new Map<string, { member: FacultyRegisterRow; rows: WorkloadRow[] }>();
  if (semester) {
    for (const [id, member] of members) {
      const rows = grouped.get(id) ?? [];
      const matching = cadre ? rows.filter((row) => (row.quadro?.trim() || unknown) === cadre) : rows;
      // Com linha no semestre, o quadro vem da carga; sem linha, a seleção usa o cadastro.
      if (cadre && (rows.length ? !matching.length : member.quadro?.trim() !== cadre)) continue;
      scoped.set(id, { member, rows: matching });
    }
  }
  const params = new URLSearchParams({ semestre: semester, categoria: category });
  return {
    scoped,
    filters: { ...filters, quadro: cadre, semestre: semester, categoria: category },
    options: { ...options, quadros: cadres, periods, categories },
    csvHref: `${facultyFilterHref("/vrac/api/docentes/carga-horaria", { ...filters, quadro: cadre })}&${params}`,
  };
}

function summarizeWorkload({ scoped, filters, options, csvHref }: ReturnType<typeof resolveWorkloadScope>) {
  const semester = filters.semestre;
  const details = [...scoped].map(([id, { member, rows }]) => {
    const real = sumKnown(rows.map((row) => row.horasReais));
    const contracts = new Set(rows.flatMap((row) => row.chContratada === null ? [] : [row.chContratada]));
    const indicators = new Set(rows.map((row) => workloadIndicator(row.horasReais, row.quadro)));
    const cadres = sorted(rows.map((row) => row.quadro?.trim() || unknown));
    return {
      id, departamento: member.departamento.trim() || unknown, category: member.categoria?.trim() || unknown,
      quadro: cadres.length === 0 ? member.quadro?.trim() || unknown : cadres.length === 1 ? cadres[0] : "Quadros distintos",
      indicator: indicators.size === 0 ? null : indicators.size === 1 ? [...indicators][0] : "Resultados distintos",
      real, contracted: contracts.size === 1 ? [...contracts][0] : null,
      conflict: contracts.size > 1,
      coverage: rows.length === 0 ? "Sem linha na fonte" : real === null ? "Nulo na fonte"
        : rows.some((row) => row.horasReais === null) ? "Parcial" : "Informado",
    };
  }).sort((a, b) => (b.real ?? -Infinity) - (a.real ?? -Infinity) || a.id.localeCompare(b.id));

  function distribution<K extends string | number | null>(getKey: (row: (typeof details)[number]) => K) {
    const counts = new Map<K, Map<string, number>>();
    for (const row of details) {
      if (row.coverage === "Sem linha na fonte") continue;
      const key = getKey(row);
      const byCadre = counts.get(key) ?? new Map<string, number>();
      byCadre.set(row.quadro, (byCadre.get(row.quadro) ?? 0) + 1);
      counts.set(key, byCadre);
    }
    return [...counts].flatMap(([label, byCadre]) =>
      [...byCadre].map(([quadro, count]) => ({ label, quadro, count })));
  }
  return {
    filters,
    options,
    details,
    totals: {
      vinculos: semester ? details.length : null,
      real: sumKnown(details.map((row) => row.real)),
      semLinha: semester ? details.filter((row) => row.coverage === "Sem linha na fonte").length : null,
      nulos: semester ? details.filter((row) => row.coverage === "Nulo na fonte").length : null,
      parciais: semester ? details.filter((row) => row.coverage === "Parcial").length : null,
    },
    distributions: [
      { title: "Por indicador de CH", rows: distribution((row) => row.indicator).sort((a, b) =>
        (indicatorRank.get(a.label ?? "") ?? indicatorRank.size) - (indicatorRank.get(b.label ?? "") ?? indicatorRank.size)) },
      { title: "Por Horas Reais", rows: distribution((row) => row.real) },
      { title: "Por CH Contratada", rows: distribution((row) => row.contracted) },
    ],
    csvHref,
  };
}

function compareAllocations(a: TeachingAllocation, b: TeachingAllocation) {
  return a.disciplina.localeCompare(b.disciplina) || a.turma.localeCompare(b.turma);
}

export function computeFacultyWorkloadSummary(
  register: FacultyRegisterRow[], source: WorkloadRow[], allocations: readonly AllocationKey[], raw: FilterInput,
) {
  const scope = resolveWorkloadScope(register, source, allocations, raw);
  const classCounts = new Map<string, number>();
  for (const { vinculoId, semestre } of allocations) {
    if (semestre === scope.filters.semestre && scope.scoped.has(vinculoId)) {
      classCounts.set(vinculoId, (classCounts.get(vinculoId) ?? 0) + 1);
    }
  }
  const summary = summarizeWorkload(scope);
  return {
    ...summary,
    details: summary.details.map((row) => ({ ...row, classCount: classCounts.get(row.id) ?? 0 })),
  };
}

export function computeFacultyWorkload(
  register: FacultyRegisterRow[], source: WorkloadRow[], allocations: TeachingAllocation[], raw: FilterInput,
) {
  return facultyWorkloadWithClasses(computeFacultyWorkloadSummary(register, source, allocations, raw), allocations);
}

type FacultyWorkloadSummary = ReturnType<typeof computeFacultyWorkloadSummary>;

export function facultyWorkloadWithClasses(summary: FacultyWorkloadSummary, allocations: TeachingAllocation[]) {
  const eligible = new Set(summary.details.filter((row) => row.classCount > 0).map((row) => row.id));
  const byTeacher = new Map<string, TeachingAllocation[]>();
  for (const allocation of allocations) {
    if (allocation.semestre !== summary.filters.semestre || !eligible.has(allocation.vinculoId)) continue;
    const classes = byTeacher.get(allocation.vinculoId) ?? [];
    classes.push(allocation);
    byTeacher.set(allocation.vinculoId, classes);
  }
  return {
    ...summary,
    details: summary.details.map(({ classCount, ...row }) => ({
      ...row, classes: classCount ? (byTeacher.get(row.id) ?? []).sort(compareAllocations) : [],
    })),
  };
}

function classesForTeacher(allocations: TeachingAllocation[], id: string, semester: string) {
  return allocations.filter((row) => row.vinculoId === id && row.semestre === semester).sort(compareAllocations);
}

export function selectFacultyWorkloadClasses(
  register: FacultyRegisterRow[], source: WorkloadRow[], allocations: TeachingAllocation[], raw: FilterInput, id: string,
) {
  const scope = resolveWorkloadScope(register, source, allocations, raw);
  if (!scope.scoped.has(id)) return null;
  return classesForTeacher(allocations, id, scope.filters.semestre);
}

export function facultyWorkloadClassesFromSummary(summary: FacultyWorkloadSummary, allocations: TeachingAllocation[], id: string) {
  const member = summary.details.find((row) => row.id === id);
  if (!member) return null;
  return member.classCount ? classesForTeacher(allocations, id, summary.filters.semestre) : [];
}

export function facultyWorkloadCsv(result: ReturnType<typeof computeFacultyWorkload>, type: "docentes" | "turmas") {
  const rows: (string | number | null)[][] = [
    type === "docentes"
      ? ["Semestre", "Vínculo fictício", "Departamento", "Quadro", "Categoria", "Horas Reais", "CH Contratada", "Indicador de CH", "Cobertura", "Contrato conflitante"]
      : ["Semestre", "Vínculo fictício", "Departamento de alocação", "Departamento de oferta", "Disciplina", "Nome", "Turma", "Nível", "Créditos", "CH Real na disciplina", "Vagas ocupadas"],
  ];
  for (const row of result.details) {
    if (type === "docentes") {
      rows.push([result.filters.semestre, row.id, row.departamento, row.quadro, row.category, row.real, row.contracted,
        row.indicator, row.coverage, row.conflict ? "Sim" : "Não"]);
    } else {
      for (const item of row.classes) {
        rows.push([item.semestre, row.id, row.departamento, item.oferta, item.disciplina, item.nome,
          item.turma, item.nivel, item.creditos, item.chNaDisciplina, item.vagasOcupadas]);
      }
    }
  }
  return `\uFEFF${rows.map((row) => row.map((cell) => cell === null ? "" : csvCell(cell)).join(";")).join("\r\n")}\r\n`;
}
