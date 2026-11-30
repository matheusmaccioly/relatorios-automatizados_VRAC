import {
  FacultyInputError, computeFacultyOverview, csvCell, facultyFilterHref, parseFacultyFilters,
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

export function computeFacultyWorkload(
  register: FacultyRegisterRow[], source: WorkloadRow[], allocations: TeachingAllocation[], raw: FilterInput,
) {
  const { filters, options } = computeFacultyOverview(register, parseFacultyFilters({ ...raw, quadro: undefined }));
  const records = source.filter((row) => semesterFormat.test(row.semestre));
  const periods = sorted(records.map((row) => row.semestre));
  const cadres = sorted(records.map((row) => row.quadro?.trim() || unknown));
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
  const members = new Map(register.filter((row) => row.vinculoId &&
    departments.has(row.departamento.trim() || unknown) &&
    (!filters.departamento || (row.departamento.trim() || unknown) === filters.departamento) &&
    (!filters.situacao || (row.situacao?.trim() || "Não informada") === filters.situacao) &&
    (!category || (row.categoria?.trim() || unknown) === category)).map((row) => [row.vinculoId, row]));

  const grouped = new Map<string, WorkloadRow[]>();
  for (const row of records) {
    if (!members.has(row.vinculoId) || row.semestre !== semester ||
        (cadre && (row.quadro?.trim() || unknown) !== cadre)) continue;
    const rows = grouped.get(row.vinculoId) ?? [];
    rows.push(row);
    grouped.set(row.vinculoId, rows);
  }
  const byTeacher = new Map<string, TeachingAllocation[]>();
  for (const allocation of allocations) {
    if (allocation.semestre !== semester || !grouped.has(allocation.vinculoId)) continue;
    const classes = byTeacher.get(allocation.vinculoId) ?? [];
    classes.push(allocation);
    byTeacher.set(allocation.vinculoId, classes);
  }
  const details = [...grouped].map(([id, rows]) => {
    const member = members.get(id)!;
    const real = sumKnown(rows.map((row) => row.horasReais));
    const contracts = new Set(rows.flatMap((row) => row.chContratada === null ? [] : [row.chContratada]));
    const indicators = new Set(rows.map((row) => workloadIndicator(row.horasReais, row.quadro)));
    const cadres = sorted(rows.map((row) => row.quadro?.trim() || unknown));
    return {
      id, departamento: member.departamento.trim() || unknown, category: member.categoria?.trim() || unknown,
      quadro: cadres.length === 1 ? cadres[0] : "Quadros distintos",
      indicator: indicators.size === 1 ? [...indicators][0] : "Resultados distintos",
      real, contracted: contracts.size === 1 ? [...contracts][0] : null,
      conflict: contracts.size > 1,
      coverage: real === null ? "Nulo na fonte" : rows.some((row) => row.horasReais === null) ? "Parcial" : "Informado",
      classes: (byTeacher.get(id) ?? []).sort((a, b) =>
        a.disciplina.localeCompare(b.disciplina) || a.turma.localeCompare(b.turma)),
    };
  }).sort((a, b) => (b.real ?? -Infinity) - (a.real ?? -Infinity) || a.id.localeCompare(b.id));

  function distribution<K extends string | number | null>(getKey: (row: (typeof details)[number]) => K) {
    const counts = new Map<K, Map<string, number>>();
    for (const row of details) {
      const key = getKey(row);
      const byCadre = counts.get(key) ?? new Map<string, number>();
      byCadre.set(row.quadro, (byCadre.get(row.quadro) ?? 0) + 1);
      counts.set(key, byCadre);
    }
    return [...counts].flatMap(([label, byCadre]) =>
      [...byCadre].map(([quadro, count]) => ({ label, quadro, count })));
  }
  const params = new URLSearchParams({ semestre: semester, categoria: category });
  return {
    filters: { ...filters, quadro: cadre, semestre: semester, categoria: category },
    options: { ...options, quadros: cadres, periods, categories },
    details,
    totals: {
      vinculos: details.length || null, real: sumKnown(details.map((row) => row.real)),
      missing: details.length ? details.filter((row) => row.real === null).length : null,
      partial: details.some((row) => row.real === null || row.coverage === "Parcial"),
    },
    distributions: [
      { title: "Por indicador de CH", rows: distribution((row) => row.indicator).sort((a, b) =>
        (indicatorRank.get(a.label) ?? indicatorRank.size) - (indicatorRank.get(b.label) ?? indicatorRank.size)) },
      { title: "Por Horas Reais", rows: distribution((row) => row.real) },
      { title: "Por CH Contratada", rows: distribution((row) => row.contracted) },
    ],
    csvHref: `${facultyFilterHref("/vrac/api/docentes/carga-horaria", { ...filters, quadro: cadre })}&${params}`,
  };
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
