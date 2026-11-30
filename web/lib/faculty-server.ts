import "server-only";

import sql from "mssql";
import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { computeFacultyComparison } from "./faculty-comparison";
import { computeFacultyHistory, type HistoryRow } from "./faculty-history";
import { computeFacultyFunctions, type FunctionEvent, type FunctionsRegisterRow } from "./faculty-functions";
import { computeFacultyWorkload, type TeachingAllocation, type WorkloadRow } from "./faculty-workload";
import {
  computeFacultyOverview,
  parseFacultyFilters,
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

async function readFacultyRegister(includeCategory = false): Promise<FacultyRegisterRow[]> {
  if (process.env.VRAC_DATA_MODE === "synthetic-file") {
    const path = process.env.VRAC_SYNTHETIC_FACULTY_FILE;
    if (!path || !isAbsolute(path)) throw new Error("Informe o caminho absoluto da amostra.");
    const rows: unknown = JSON.parse(await readFile(path, "utf8"));
    if (!Array.isArray(rows) || !rows.every(isSyntheticRegisterRow)) {
      throw new Error("A amostra fictícia possui formato inválido.");
    }
    return rows;
  }
  const pool = await getPool();
  const query = includeCategory ? facultyComparisonQuery : facultyRegisterQuery;
  return (await pool.request().query<FacultyRegisterRow>(query)).recordset;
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

export async function getFacultyOverview(raw: FilterInput) {
  const filters = parseFacultyFilters(raw);
  return computeFacultyOverview(await readFacultyRegister(), filters);
}

export async function getFacultyComparison(raw: FilterInput) {
  return computeFacultyComparison(await readFacultyRegister(true), raw);
}

export async function getFacultyHistory(raw: FilterInput) {
  const path = process.env.VRAC_SYNTHETIC_HISTORY_FILE;
  if (process.env.VRAC_DATA_MODE !== "synthetic-file" || !path || !isAbsolute(path)) {
    throw new Error("Selecione a amostra fictícia do histórico.");
  }
  const rows: unknown = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(rows) || !rows.every(isSyntheticHistoryRow)) {
    throw new Error("A amostra fictícia do histórico possui formato inválido.");
  }
  return computeFacultyHistory(rows, raw);
}

function isSyntheticHistoryRow(value: unknown): value is HistoryRow {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.departamento === "string" && typeof row.competencia === "string" &&
    (row.pessoaId === null || (typeof row.pessoaId === "string" && /^fixture-person-\d+$/u.test(row.pessoaId))) &&
    [row.quadro, row.categoria, row.situacao, row.lote, row.afastamento]
      .every((field) => field === null || typeof field === "string");
}

export async function getFacultyFunctions(raw: FilterInput) {
  const path = process.env.VRAC_SYNTHETIC_FUNCTIONS_FILE;
  if (process.env.VRAC_DATA_MODE !== "synthetic-file" || !path || !isAbsolute(path)) {
    throw new Error("Selecione a amostra fictícia de gratificações e funções.");
  }
  const sample: unknown = JSON.parse(await readFile(path, "utf8"));
  if (typeof sample !== "object" || sample === null) throw new Error("Amostra fictícia inválida.");
  const { cadastro, gratificacoes } = sample as Record<string, unknown>;
  if (!Array.isArray(cadastro) || !cadastro.every(isFunctionsRegisterRow) ||
      new Set(cadastro.map((row) => row.vinculoId)).size !== cadastro.length ||
      !Array.isArray(gratificacoes) || !gratificacoes.every(isFunctionEvent)) {
    throw new Error("A amostra fictícia de gratificações possui formato inválido.");
  }
  return computeFacultyFunctions(cadastro, gratificacoes, raw);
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

export async function getFacultyWorkload(raw: FilterInput) {
  const path = process.env.VRAC_SYNTHETIC_WORKLOAD_FILE;
  if (process.env.VRAC_DATA_MODE !== "synthetic-file" || !path || !isAbsolute(path)) {
    throw new Error("Selecione a amostra fictícia de carga horária.");
  }
  const sample: unknown = JSON.parse(await readFile(path, "utf8"));
  if (typeof sample !== "object" || sample === null) throw new Error("Amostra fictícia inválida.");
  const { cadastro, horas, turmas } = sample as Record<string, unknown>;
  if (!Array.isArray(cadastro) || !cadastro.every(isSyntheticRegisterRow) ||
      new Set(cadastro.map((row) => row.vinculoId)).size !== cadastro.length ||
      !Array.isArray(horas) || !horas.every(isWorkloadRow) ||
      !Array.isArray(turmas) || !turmas.every(isTeachingAllocation)) {
    throw new Error("A amostra fictícia de carga horária possui formato inválido.");
  }
  return computeFacultyWorkload(cadastro, horas, turmas, raw);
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
  return typeof row.vinculoId === "string" && /^fixture-link-\d+$/u.test(row.vinculoId) &&
    typeof row.semestre === "string" && /^\d{4}\.[12]$/u.test(row.semestre);
}

function isNullableNumber(value: unknown) {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}
