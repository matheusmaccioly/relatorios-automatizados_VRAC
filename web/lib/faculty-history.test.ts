import assert from "node:assert/strict";
import test from "node:test";
import { FacultyInputError } from "./faculty";
import {
  computePreparedFacultyHistory, facultyHistoryCacheScope, facultyHistoryCsv, prepareFacultyHistory, type HistoryRow,
} from "./faculty-history";

const first: HistoryRow = {
  departamento: "INF", competencia: "2025-07", pessoaId: "fixture-person-1",
  quadro: "PROF PRINCIPAL", categoria: "Titular", situacao: "A", lote: "3", afastamento: null,
};
const source = prepareFacultyHistory([
  first,
  { ...first, departamento: "ECO", quadro: "PROF QCI", categoria: "Assistente", competencia: "2026-08" },
]);

test("histórico normaliza os filtros efetivos e ignora parâmetros de exportação", () => {
  const implicit = facultyHistoryCacheScope(source, { departamento: "INF" });
  const explicit = facultyHistoryCacheScope(source, {
    formato: "zip", departamento: " INF ", quadro: "", categoria: "", inicio: "2025.1", fim: "2026.2",
  });
  assert.deepEqual(explicit, implicit);
  for (const filter of [
    { departamento: "ECO" }, { quadro: "PROF QCI" }, { categoria: "Assistente" },
    { inicio: "2025.2" }, { inicio: "" }, { fim: "2026.1" },
  ]) {
    assert.notEqual(facultyHistoryCacheScope(source, { departamento: "INF", ...filter }).key, implicit.key);
  }
});

test("histórico valida filtros antes do cache e exporta o intervalo inteiro", () => {
  assert.throws(() => facultyHistoryCacheScope(source, { inicio: ["2025.1", "2025.2"] }), FacultyInputError);
  assert.throws(() => facultyHistoryCacheScope(source, { departamento: "IND" }), FacultyInputError);
  assert.throws(() => facultyHistoryCacheScope(source, { inicio: "2026.1", fim: "2025.2" }), FacultyInputError);

  const { scope } = facultyHistoryCacheScope(source, { pagina: "2", formato: "csv" });
  const history = computePreparedFacultyHistory(source, scope);
  assert.deepEqual(history.table.map(({ period }) => period), ["2025.1", "2025.2", "2026.1", "2026.2"]);
  assert.equal(history.table[0].total, 1);
  assert.equal(history.table[1].total, null);
  assert.equal(history.table[3].months[0].total, 1);
  assert.equal(facultyHistoryCsv(history).trimEnd().split("\r\n").length, 29);
});
