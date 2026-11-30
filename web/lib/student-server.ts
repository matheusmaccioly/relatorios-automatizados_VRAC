import "server-only";

import { readFile } from "node:fs/promises";
import { extname, isAbsolute } from "node:path";
import { computeScholarships, computeStudents, type StudentSample } from "./student-analyses";
import { computePayments, parsePaymentExtract } from "./student-payments";
import type { FilterInput } from "./faculty";
import type { StudentFacets } from "./student-filter-options";

export function isStudentAnalysis(value: string): value is "alunos" | "bolsas" | "pagantes" {
  return value === "alunos" || value === "bolsas" || value === "pagantes";
}

const studentId = (value: unknown) => typeof value === "string" && /^fixture-student-\d+$/u.test(value);
const period = (value: unknown) => typeof value === "string" && /^\d{4}[12]$/u.test(value);
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const historyLabels = ["situacao", "departamento", "centro", "curso", "nomeCurso", "habilitacao",
  "nomeHabilitacao", "turno", "nivel", "tipoIngresso"];

async function readSample(): Promise<StudentSample> {
  const path = process.env.VRAC_SYNTHETIC_STUDENTS_FILE;
  if (!path || !isAbsolute(path) || extname(path).toLowerCase() !== ".json") throw new Error("Fonte fictícia de alunos indisponível.");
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
  return sample as unknown as StudentSample;
}

export async function getStudentAnalysis(id: "alunos" | "bolsas" | "pagantes", raw: FilterInput) {
  if (process.env.VRAC_DATA_MODE !== "synthetic-file") throw new Error("Selecione o modo fictício local.");
  const aggregate = process.env.VRAC_SYNTHETIC_PAYMENTS_FILE;
  const result = id === "pagantes"
    ? await (async () => {
        if (!aggregate || !isAbsolute(aggregate) || extname(aggregate).toLowerCase() !== ".tsv") {
          throw new Error("Extrato agregado fictício indisponível.");
        }
        const bytes = await readFile(aggregate);
        if (bytes.length > 262144 || bytes.includes(0)) throw new Error("Extrato agregado inválido.");
        return computePayments(parsePaymentExtract(bytes.toString("utf8")), raw);
      })()
    : await (async () => {
        const sample = await readSample();
        const computed = id === "bolsas" ? computeScholarships(sample, raw) : computeStudents(sample, raw);
        const academic = sample.historico.map(({ centro, departamento, curso, habilitacao }) => ({
          centro: centro || "sem-valor", departamento: departamento || "sem-valor",
          curso: curso || "sem-valor", habilitacao: habilitacao || "sem-valor",
        }));
        const facets: StudentFacets = { academic: uniqueFacets(academic) };
        if (id === "bolsas") {
          facets.movements = uniqueFacets(sample.bolsas.map(({ competencia, setor, tipo }) => ({
            semestre: `${competencia.slice(0, 4)}${Number(competencia.slice(5)) <= 6 ? 1 : 2}`,
            competencia, setor: setor || "Não informado", tipo: tipo || "Não informado",
          })));
        }
        return { ...computed, facets };
      })();
  const context = result.filters.map((field) => `${field.label}: ${field.choices.find((choice) =>
    choice.value === field.value)?.label ?? "Todos"}`).join(" · ");
  return { ...result, report: { ...result.report, context } };
}

function uniqueFacets<T extends Record<string, string>>(values: T[]): T[] {
  return [...new Map(values.map((item) => [JSON.stringify(item), item])).values()];
}
