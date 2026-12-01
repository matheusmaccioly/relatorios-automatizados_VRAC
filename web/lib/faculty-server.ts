import "server-only";

import sql from "mssql";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import {
  computeFacultyComparisonForScope, facultyComparisonCacheScope, prepareFacultyComparison,
} from "./faculty-comparison";
import {
  computePreparedFacultyHistory, facultyHistoryCacheScope, prepareFacultyHistory, type HistoryRow,
} from "./faculty-history";
import {
  computeFacultyFunctionsForScope, facultyFunctionsCacheScope, prepareFacultyFunctionsSample,
  type FunctionEvent, type FunctionsRegisterRow,
} from "./faculty-functions";
import {
  computeFacultyWorkloadSummary, facultyWorkloadCacheScope, facultyWorkloadClassesFromSummary,
  facultyWorkloadDefaults, facultyWorkloadWithClasses,
  type TeachingAllocation, type WorkloadRow,
} from "./faculty-workload";
import { processFileScopeCache, processVersionedScopeCache } from "./file-scope-cache";
import { departmentRows, requireDepartmentAccess } from "./vrac-access";
import type { DepartmentAccess } from "./vrac-auth";
import {
  FacultyInputError,
  computeFacultyOverviewForScope,
  parseFacultyFilters,
  prepareFacultyOverview,
  resolveFacultyFilters,
  type FacultyRegisterRow,
  type FilterInput,
} from "./faculty";

let poolPromise: Promise<sql.ConnectionPool> | undefined;

function getPool(): Promise<sql.ConnectionPool> {
  if (poolPromise) return poolPromise;

  const user = process.env.VRAC_SQL_USER?.trim();
  const password = process.env.VRAC_SQL_PASSWORD;
  const port = Number(process.env.VRAC_SQL_PORT ?? "1433");
  if (
    process.env.VRAC_DATA_MODE !== "synthetic" ||
    !user ||
    user.toLowerCase() === "sa" ||
    !password ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error("Configuração do SQL Server fictício ausente ou inválida.");
  }

  const pool = new sql.ConnectionPool({
    server: "localhost",
    port,
    database: "PUC_OLAP",
    user,
    password,
    connectionTimeout: 5_000,
    requestTimeout: 10_000,
    options: { encrypt: true, trustServerCertificate: false },
    pool: { max: 4, min: 0, idleTimeoutMillis: 30_000 },
  });
  // O pool emite erros de conexão também quando não há uma consulta aguardando.
  pool.on("error", () => console.error("[VRAC] Erro no pool SQL Server fictício."));
  poolPromise = pool.connect().catch((error: unknown) => {
    poolPromise = undefined;
    throw error;
  });
  return poolPromise;
}

// Projeção mínima da fixture. Identificadores são usados somente na contagem no servidor.
const facultyRegisterQuery = `
  SELECT departamento_alocacao AS departamento,
         quadro,
         situacao,
         vinculo_id AS vinculoId
  FROM vrac.vw_docentes_cadastro
`;

async function readFacultyRegisterFile(path: string): Promise<FacultyRegisterRow[]> {
  const rows: unknown = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(rows) || !rows.every(isSyntheticRegisterRow)) {
    throw new Error("A amostra fictícia possui formato inválido.");
  }
  return rows;
}

function facultyRegisterPath() {
  const path = process.env.VRAC_SYNTHETIC_FACULTY_FILE;
  if (!path || !isAbsolute(path)) throw new Error("Informe o caminho absoluto da amostra.");
  return path;
}

async function readFacultyRegisterSql(includeCategory: boolean, access: DepartmentAccess): Promise<FacultyRegisterRow[]> {
  const pool = await getPool();
  const query = includeCategory ? facultyComparisonQuery : facultyRegisterQuery;
  const request = pool.request();
  const parameters = [...(access.departments ?? [])].map((department, index) => {
    const name = `department${index}`;
    request.input(name, department);
    return `@${name}`;
  });
  const filter = parameters.length ? `WHERE departamento_alocacao IN (${parameters.join(", ")})` : "";
  return (await request.query<FacultyRegisterRow>(query + filter)).recordset;
}

function facultyRegisterVersion(rows: FacultyRegisterRow[]) {
  // A projeção não possui ordem garantida nem uma versão própria.
  const signatures = rows.map(({ departamento, quadro, situacao, vinculoId, categoria }) =>
    JSON.stringify({ departamento, quadro, situacao, vinculoId, categoria })).sort();
  return createHash("sha256").update(signatures.join("\n")).digest("hex");
}

function isSyntheticRegisterRow(value: unknown): value is FacultyRegisterRow {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.departamento === "string" &&
    [row.quadro, row.situacao, row.categoria].every((field) => field === null || typeof field === "string") &&
    typeof row.vinculoId === "string" && /^fixture-link-\d+$/u.test(row.vinculoId);
}

const facultyComparisonQuery = `
  SELECT departamento_alocacao AS departamento, quadro, situacao, categoria,
         vinculo_id AS vinculoId
  FROM vrac.vw_docentes_cadastro
`;

type OverviewSample = ReturnType<typeof prepareFacultyOverview>;
type OverviewResult = ReturnType<typeof computeFacultyOverviewForScope>;
type ComparisonSample = ReturnType<typeof prepareFacultyComparison>;
type ComparisonResult = ReturnType<typeof computeFacultyComparisonForScope>;

export async function getFacultyOverview(raw: FilterInput) {
  const access = await requireDepartmentAccess();
  const selected = parseFacultyFilters(raw);
  const resolve = ({ options }: OverviewSample) => {
    const scope = resolveFacultyFilters(options, selected);
    return { key: JSON.stringify(scope), scope };
  };
  if (process.env.VRAC_DATA_MODE === "synthetic-file") {
    return processFileScopeCache<OverviewSample, OverviewResult>("overview", async (path) =>
      prepareFacultyOverview(departmentRows(await readFacultyRegisterFile(path), access)), access.key)
      .get(facultyRegisterPath(), resolve, computeFacultyOverviewForScope);
  }
  const rows = await readFacultyRegisterSql(false, access);
  return processVersionedScopeCache<FacultyRegisterRow[], OverviewSample, OverviewResult>(
    "sql-overview", prepareFacultyOverview, access.key,
  ).get(facultyRegisterVersion(rows), rows, resolve, computeFacultyOverviewForScope);
}

export async function getFacultyComparison(raw: FilterInput) {
  const access = await requireDepartmentAccess();
  const resolve = (sample: ComparisonSample) => facultyComparisonCacheScope(raw, sample);
  if (process.env.VRAC_DATA_MODE === "synthetic-file") {
    return processFileScopeCache<ComparisonSample, ComparisonResult>("comparison", async (path) =>
      prepareFacultyComparison(departmentRows(await readFacultyRegisterFile(path), access)), access.key)
      .get(facultyRegisterPath(), resolve, computeFacultyComparisonForScope);
  }
  const rows = await readFacultyRegisterSql(true, access);
  return processVersionedScopeCache<FacultyRegisterRow[], ComparisonSample, ComparisonResult>(
    "sql-comparison", prepareFacultyComparison, access.key,
  ).get(facultyRegisterVersion(rows), rows, resolve, computeFacultyComparisonForScope);
}

async function readHistorySample(path: string, access: DepartmentAccess) {
  const rows: unknown = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(rows) || !rows.every(isSyntheticHistoryRow)) {
    throw new Error("A amostra fictícia do histórico possui formato inválido.");
  }
  return prepareFacultyHistory(departmentRows(rows, access));
}

export async function getFacultyHistory(raw: FilterInput) {
  const access = await requireDepartmentAccess();
  const path = process.env.VRAC_SYNTHETIC_HISTORY_FILE;
  if (process.env.VRAC_DATA_MODE !== "synthetic-file" || !path || !isAbsolute(path)) {
    throw new Error("Selecione a amostra fictícia do histórico.");
  }
  return processFileScopeCache<Awaited<ReturnType<typeof readHistorySample>>, ReturnType<typeof computePreparedFacultyHistory>>(
    "history", (file) => readHistorySample(file, access), access.key,
  ).get(path, (sample) => facultyHistoryCacheScope(sample, raw), computePreparedFacultyHistory);
}

function isSyntheticHistoryRow(value: unknown): value is HistoryRow {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.departamento === "string" && typeof row.competencia === "string" &&
    (row.pessoaId === null || (typeof row.pessoaId === "string" && /^fixture-person-\d+$/u.test(row.pessoaId))) &&
    [row.quadro, row.categoria, row.situacao, row.lote, row.afastamento]
      .every((field) => field === null || typeof field === "string");
}

async function readFunctionsSample(path: string, access: DepartmentAccess) {
  const sample: unknown = JSON.parse(await readFile(path, "utf8"));
  if (typeof sample !== "object" || sample === null) throw new Error("Amostra fictícia inválida.");
  const { cadastro, gratificacoes } = sample as Record<string, unknown>;
  if (!Array.isArray(cadastro) || !cadastro.every(isFunctionsRegisterRow) ||
      new Set(cadastro.map((row) => row.vinculoId)).size !== cadastro.length ||
      !Array.isArray(gratificacoes) || !gratificacoes.every(isFunctionEvent)) {
    throw new Error("A amostra fictícia de gratificações possui formato inválido.");
  }
  const scopedRegister = departmentRows(cadastro, access);
  const ids = new Set(scopedRegister.map((row) => row.vinculoId));
  return prepareFacultyFunctionsSample(scopedRegister,
    access.departments ? gratificacoes.filter((row) => ids.has(row.vinculoId)) : gratificacoes);
}

export async function getFacultyFunctions(raw: FilterInput) {
  const access = await requireDepartmentAccess();
  const path = process.env.VRAC_SYNTHETIC_FUNCTIONS_FILE;
  if (process.env.VRAC_DATA_MODE !== "synthetic-file" || !path || !isAbsolute(path)) {
    throw new Error("Selecione a amostra fictícia de gratificações e funções.");
  }
  return processFileScopeCache<Awaited<ReturnType<typeof readFunctionsSample>>, ReturnType<typeof computeFacultyFunctionsForScope>>(
    "functions", (file) => readFunctionsSample(file, access), access.key,
  ).get(path, (sample) => facultyFunctionsCacheScope(raw, sample), computeFacultyFunctionsForScope);
}

function isFunctionsRegisterRow(value: unknown): value is FunctionsRegisterRow {
  if (!isSyntheticRegisterRow(value)) return false;
  const { duplaFuncao } = value as FacultyRegisterRow & { duplaFuncao?: unknown };
  return duplaFuncao === null || typeof duplaFuncao === "string";
}

function isFunctionEvent(value: unknown): value is FunctionEvent {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.vinculoId === "string" && /^fixture-link-\d+$/u.test(row.vinculoId) &&
    typeof row.competencia === "string" &&
    [row.distribuicao, row.gratificacao, row.papel].every((field) => field === null || typeof field === "string");
}

async function readWorkloadSample(path: string, access: DepartmentAccess) {
  const sample: unknown = JSON.parse(await readFile(path, "utf8"));
  if (typeof sample !== "object" || sample === null) throw new Error("Amostra fictícia inválida.");
  const { cadastro, horas, turmas } = sample as Record<string, unknown>;
  if (!Array.isArray(cadastro) || !cadastro.every(isSyntheticRegisterRow) ||
      new Set(cadastro.map((row) => row.vinculoId)).size !== cadastro.length ||
      !Array.isArray(horas) || !horas.every(isWorkloadRow) ||
      !Array.isArray(turmas) || !turmas.every(isTeachingAllocation)) {
    throw new Error("A amostra fictícia de carga horária possui formato inválido.");
  }
  const scopedRegister = departmentRows(cadastro, access);
  const ids = new Set(scopedRegister.map((row) => row.vinculoId));
  const workload = access.departments ? horas.filter((row) => ids.has(row.vinculoId)) : horas;
  const classes = access.departments ? turmas.filter((row) => ids.has(row.vinculoId)) : turmas;
  return { cadastro: scopedRegister, horas: workload, turmas: classes,
    defaults: facultyWorkloadDefaults(scopedRegister, workload, classes) };
}

type WorkloadSample = Awaited<ReturnType<typeof readWorkloadSample>>;
type CachedWorkload = {
  summary: ReturnType<typeof computeFacultyWorkloadSummary>;
  turmas: TeachingAllocation[];
  full?: ReturnType<typeof facultyWorkloadWithClasses>;
};

async function getWorkloadScope(raw: FilterInput) {
  const access = await requireDepartmentAccess();
  const path = process.env.VRAC_SYNTHETIC_WORKLOAD_FILE;
  if (process.env.VRAC_DATA_MODE !== "synthetic-file" || !path || !isAbsolute(path)) {
    throw new Error("Selecione a amostra fictícia de carga horária.");
  }
  return processFileScopeCache<WorkloadSample, CachedWorkload>(
    "workload", (file) => readWorkloadSample(file, access), access.key,
  ).get(path, (sample) => facultyWorkloadCacheScope(raw, sample.defaults),
    ({ cadastro, horas, turmas }, scope) => ({
      summary: computeFacultyWorkloadSummary(cadastro, horas, turmas, scope),
      turmas,
    }));
}

export async function getFacultyWorkload(raw: FilterInput) {
  const cached = await getWorkloadScope(raw);
  return cached.full ??= facultyWorkloadWithClasses(cached.summary, cached.turmas);
}

export async function getFacultyWorkloadSummary(raw: FilterInput) {
  return (await getWorkloadScope(raw)).summary;
}

export async function getFacultyWorkloadClasses(raw: FilterInput) {
  const id = raw.vinculoId;
  if (!isFixtureLinkId(id)) throw new FacultyInputError("Selecione um vínculo válido.");
  const { summary, turmas, full } = await getWorkloadScope(raw);
  const classes = full ? full.details.find((row) => row.id === id)?.classes ?? null
    : facultyWorkloadClassesFromSummary(summary, turmas, id);
  return classes?.map(({ vinculoId, semestre, oferta, disciplina, nome, turma, nivel, creditos, chNaDisciplina, vagasOcupadas }) => ({
    vinculoId, semestre, oferta, disciplina, nome, turma, nivel, creditos, chNaDisciplina, vagasOcupadas,
  })) ?? null;
}

function isWorkloadRow(value: unknown): value is WorkloadRow {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return hasWorkloadKey(row) && (row.quadro === null || typeof row.quadro === "string") &&
    [row.horasReais, row.chContratada].every(isNullableNumber);
}

function isTeachingAllocation(value: unknown): value is TeachingAllocation {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return hasWorkloadKey(row) && (row.nome === null || typeof row.nome === "string") &&
    [row.oferta, row.disciplina, row.turma, row.nivel].every((field) => typeof field === "string") &&
    typeof row.creditos === "number" && Number.isFinite(row.creditos) &&
    [row.chNaDisciplina, row.vagasOcupadas].every(isNullableNumber);
}

function hasWorkloadKey(row: Record<string, unknown>) {
  return isFixtureLinkId(row.vinculoId) &&
    typeof row.semestre === "string" && /^\d{4}\.[12]$/u.test(row.semestre);
}

function isFixtureLinkId(value: unknown): value is string {
  return typeof value === "string" && /^fixture-link-\d+$/u.test(value);
}

function isNullableNumber(value: unknown) {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}
