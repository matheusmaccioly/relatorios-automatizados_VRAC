import "server-only";

import { readFile } from "node:fs/promises";
import { extname, isAbsolute } from "node:path";
import {
  computeScholarshipsForScope, computeStudentSeries, prepareScholarshipFilters, prepareStudentGeneralFilters,
  selectScholarshipScope, selectStudentGeneralScope, semesterOf,
  type AnalysisFilter, type AnalysisReport, type StudentSample,
} from "./student-analyses";
import { computePaymentsForScope, parsePaymentExtract, preparePaymentSample, selectPaymentScope } from "./student-payments";
import type { FilterInput } from "./faculty";
import { processFileScopeCache } from "./file-scope-cache";
import type { StudentFacets } from "./student-filter-options";
import { departmentRows, requireDepartmentAccess } from "./vrac-access";
import type { DepartmentAccess } from "./vrac-auth";

export function isStudentAnalysis(value: string): value is "alunos" | "bolsas" | "pagantes" {
  return value === "alunos" || value === "bolsas" || value === "pagantes";
}

const studentId = (value: unknown) => typeof value === "string" && /^fixture-student-\d+$/u.test(value);
const period = (value: unknown) => typeof value === "string" && /^\d{4}[12]$/u.test(value);
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const historyLabels = ["situacao", "departamento", "centro", "curso", "nomeCurso", "habilitacao",
  "nomeHabilitacao", "turno", "nivel", "tipoIngresso"];

async function readSample(path: string, access: DepartmentAccess): Promise<StudentSample> {
  const sample: unknown = JSON.parse(await readFile(path, "utf8"));
  if (!object(sample) || !Array.isArray(sample.cadastro) || !Array.isArray(sample.historico) || !Array.isArray(sample.bolsas) ||
      !sample.cadastro.every((row) => object(row) && studentId(row.id) && (row.ingresso === null || period(row.ingresso))) ||
      !sample.historico.every((row) => object(row) && (row.id === null || studentId(row.id)) &&
        period(row.periodo) && period(row.ingresso) && historyLabels.every((label) => typeof row[label] === "string")) ||
      !sample.bolsas.every((row) => object(row) && (row.id === null || studentId(row.id)) &&
        typeof row.competencia === "string" && /^\d{4}-(0[1-9]|1[0-2])$/u.test(row.competencia) &&
        [row.setor, row.grupo, row.tipo].every((field) => field === null || typeof field === "string") &&
        (row.percentual === null || typeof row.percentual === "number" && Number.isFinite(row.percentual)))) {
    throw new Error("Amostra fictícia inválida.");
  }
  const data = sample as unknown as StudentSample;
  const departments = access.departments;
  if (!departments) return data;
  const historico = departmentRows(data.historico, access);
  const ids = new Set(historico.map(({ id }) => id));
  const periods = new Map<string, boolean>();
  for (const row of data.historico) {
    if (row.id === null) continue;
    const key = JSON.stringify([row.id, row.periodo]);
    // Um movimento sem departamento só é visível se o histórico do semestre estiver todo no escopo.
    periods.set(key, periods.get(key) !== false && departments.has(row.departamento.trim()));
  }
  return { historico, cadastro: data.cadastro.filter(({ id }) => ids.has(id)),
    bolsas: data.bolsas.filter(({ id, competencia }) =>
      id !== null && periods.get(JSON.stringify([id, semesterOf(competencia)])) === true) };
}

function withReportContext<T extends { filters: AnalysisFilter[]; report: AnalysisReport }>(result: T) {
  const context = result.filters.map((field) => `${field.label}: ${field.choices.find((choice) =>
    choice.value === field.value)?.label ?? "Todos"}`).join(" · ");
  return { ...result, report: { ...result.report, context } };
}

function scopedFilters<Scope extends { filters: AnalysisFilter[] }>(scope: Scope) {
  return { key: JSON.stringify(scope.filters.map(({ value }) => value)), scope };
}

function academicFacets(sample: StudentSample) {
  return uniqueFacets(sample.historico.map(({ centro, departamento, curso, habilitacao }) => ({
    centro: centro || "sem-valor", departamento: departamento || "sem-valor",
    curso: curso || "sem-valor", habilitacao: habilitacao || "sem-valor",
  })));
}

async function readGeneralStudentSample(path: string, access: DepartmentAccess) {
  const data = await readSample(path, access);
  return { data, filters: prepareStudentGeneralFilters(data), facets: { academic: academicFacets(data) } };
}

async function readScholarshipSample(path: string, access: DepartmentAccess) {
  const data = await readSample(path, access);
  const facets: StudentFacets = {
    academic: academicFacets(data),
    movements: uniqueFacets(data.bolsas.map(({ competencia, setor, tipo }) => ({
      semestre: semesterOf(competencia),
      competencia, setor: setor || "Não informado", tipo: tipo || "Não informado",
    }))),
  };
  return { data, filters: prepareScholarshipFilters(data), facets };
}

async function readPaymentSample(path: string, access: DepartmentAccess) {
  const bytes = await readFile(path);
  if (bytes.length > 262144 || bytes.includes(0)) throw new Error("Extrato agregado inválido.");
  const rows = parsePaymentExtract(bytes.toString("utf8"));
  return preparePaymentSample(access.departments ? rows.filter((row) => access.departments!.has(row.scope)) : rows);
}

export async function getStudentAnalysis(id: "alunos" | "bolsas" | "pagantes", raw: FilterInput) {
  const access = await requireDepartmentAccess();
  if (process.env.VRAC_DATA_MODE !== "synthetic-file") throw new Error("Selecione o modo fictício local.");
  if (id === "pagantes") {
    const aggregate = process.env.VRAC_SYNTHETIC_PAYMENTS_FILE;
    if (!aggregate || !isAbsolute(aggregate) || extname(aggregate).toLowerCase() !== ".tsv") {
      throw new Error("Extrato agregado fictício indisponível.");
    }
    return processFileScopeCache<Awaited<ReturnType<typeof readPaymentSample>>, ReturnType<typeof computePaymentsForScope>>(
      "payments", (file) => readPaymentSample(file, access), access.key,
    ).get(aggregate, (sample) => scopedFilters(selectPaymentScope(sample, raw)),
      (sample, scope) => withReportContext(computePaymentsForScope(sample, scope)));
  }
  const path = process.env.VRAC_SYNTHETIC_STUDENTS_FILE;
  if (!path || !isAbsolute(path) || extname(path).toLowerCase() !== ".json") throw new Error("Fonte fictícia de alunos indisponível.");
  if (id === "alunos") {
    return processFileScopeCache<Awaited<ReturnType<typeof readGeneralStudentSample>>,
      ReturnType<typeof computeStudentSeries> & { facets: StudentFacets }
    >("students", (file) => readGeneralStudentSample(file, access), access.key)
      .get(path, ({ filters }) => scopedFilters(selectStudentGeneralScope(filters, raw)),
      ({ data, facets }, scope) => withReportContext({ ...computeStudentSeries(data, scope), facets }));
  }
  return processFileScopeCache<Awaited<ReturnType<typeof readScholarshipSample>>,
    ReturnType<typeof computeScholarshipsForScope> & { facets: StudentFacets }
  >("scholarships", (file) => readScholarshipSample(file, access), access.key)
    .get(path, ({ filters }) => scopedFilters(selectScholarshipScope(filters, raw)),
    ({ data, facets }, scope) => withReportContext({ ...computeScholarshipsForScope(data, scope), facets }));
}

function uniqueFacets<T extends Record<string, string>>(values: T[]): T[] {
  return [...new Map(values.map((item) => [JSON.stringify(item), item])).values()];
}
