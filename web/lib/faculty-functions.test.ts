import assert from "node:assert/strict";
import test from "node:test";
import { FacultyInputError, type FilterInput } from "./faculty";
import {
  computeFacultyFunctionsForScope, facultyFunctionsCacheScope, facultyFunctionsCsv,
  prepareFacultyFunctionsSample, type FunctionEvent, type FunctionsRegisterRow,
} from "./faculty-functions";

const active: FunctionsRegisterRow = {
  vinculoId: "fixture-link-1", departamento: "ADM", quadro: "PRINCIPAL",
  situacao: "ATIVO", categoria: "Titular", duplaFuncao: "S",
};
const firstEvent: FunctionEvent = {
  vinculoId: active.vinculoId, competencia: "2026-07",
  distribuicao: "ADM", gratificacao: "GRATIFICAÇÃO DE FUNÇÃO", papel: "Coordenação",
};
const events = [
  ...Array.from({ length: 27 }, (_, index) => ({
    ...firstEvent, competencia: index === 0 ? "2026-07" : "2026-08",
  })),
  { ...firstEvent, vinculoId: "fixture-link-2" },
  { ...firstEvent, competencia: "2026-13" },
];
const sample = prepareFacultyFunctionsSample([
  active,
  { ...active, vinculoId: "fixture-link-2", situacao: "AFASTADO" },
  { ...active, vinculoId: "fixture-link-3", departamento: "INF", categoria: "Associado" },
], events);
const resolve = (raw: FilterInput) => facultyFunctionsCacheScope(raw, sample);

test("cache de gratificações identifica o recorte efetivo e mantém a exportação completa", () => {
  const page = resolve({ departamento: " ADM ", "pagina-gratificacoes-lancamentos": "2" });
  const download = resolve({
    departamento: "ADM", situacao: "ATIVO", inicio: "2026.1", fim: "2026.2",
    formato: "csv", tabela: "eventos",
  });
  assert.equal(page.key, download.key);
  assert.equal(resolve({ departamento: "ADM", inicio: "", fim: "" }).key, page.key);
  assert.equal(computeFacultyFunctionsForScope(sample, page.scope).events.length, 27);
  assert.equal(facultyFunctionsCsv(computeFacultyFunctionsForScope(sample, download.scope), "eventos")
    .trimEnd().split("\r\n").length, 28);

  const allStatuses = resolve({ departamento: "ADM", situacao: "" });
  assert.notEqual(allStatuses.key, page.key);
  assert.equal(computeFacultyFunctionsForScope(sample, allStatuses.scope).events.length, 28);
  assert.notEqual(resolve({ departamento: "ADM", fim: "2026.1" }).key, page.key);
  assert.notEqual(resolve({ departamento: "ADM", categoria: "Titular" }).key, page.key);
});

test("cache de gratificações mantém a validação de filtros e intervalos", () => {
  assert.throws(() => resolve({ departamento: ["ADM", "ADM"] }), FacultyInputError);
  assert.throws(() => resolve({ fim: ["2026.2", "2026.2"] }), FacultyInputError);
  assert.throws(() => resolve({ fim: "2025.1" }), FacultyInputError);
  assert.throws(() => resolve({ categoria: "Titular " }), FacultyInputError);
  assert.throws(() => resolve({ centro: "CTC", departamento: "ADM" }), FacultyInputError);
  assert.throws(() => resolve({ inicio: "2026.2", fim: "2026.1" }), /semestre inicial/u);
});
