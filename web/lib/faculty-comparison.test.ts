import assert from "node:assert/strict";
import test from "node:test";
import { FacultyInputError, type FacultyRegisterRow } from "./faculty";
import {
  computeFacultyComparison, computeFacultyComparisonForScope, facultyComparisonCacheScope, facultyComparisonCsv,
  prepareFacultyComparison,
} from "./faculty-comparison";

function row(departamento: string, quadro: string, vinculoId: string): FacultyRegisterRow {
  return { departamento, quadro, vinculoId, situacao: "ATIVO" };
}

test("comparação exige seleção quando o quadro padrão está ausente", () => {
  const register = [row("INF", "PRINCIPAL", "V1"), row("INF", "COMPLEMENTAR", "V2")];
  for (const filters of [{}, { grupos: "1" }]) {
    const pending = computeFacultyComparison(register, filters);
    assert.match(pending.selectionMessage ?? "", /PROF PRINCIPAL.*Selecione um quadro/u);
    assert.equal(pending.total, null);
    assert.deepEqual(pending.table, []);
    assert.throws(() => facultyComparisonCsv(pending), FacultyInputError);
  }

  const applied = computeFacultyComparison(register, { grupos: "1", quadroA: "PRINCIPAL" });
  assert.equal(applied.selectionMessage, null);
  assert.deepEqual(applied.groups.quadroB, []);
  assert.deepEqual(applied.total, { a: 1, b: 2, ambos: 1, percent: 50 });
  assert.match(facultyComparisonCsv(applied), /"INF";1;2;1;50,00/u);
});

test("comparação aplica o quadro padrão quando ele existe", () => {
  const register = [row("INF", "PROF PRINCIPAL", "V1"), row("INF", "COMPLEMENTAR", "V2")];
  const result = computeFacultyComparison(register, {});
  assert.equal(result.selectionMessage, null);
  assert.deepEqual(result.groups.quadroA, ["PROF PRINCIPAL"]);
  assert.deepEqual(result.total, { a: 1, b: 2, ambos: 1, percent: 50 });
});

test("participação conserva a direção geral e verifica a inclusão em cada departamento", () => {
  const register = [
    row("INF", "PRINCIPAL", "V1"), row("INF", "PRINCIPAL", "V2"), row("INF", "COMPLEMENTAR", "V1"),
    row("DIR", "PRINCIPAL", "V3"), row("DIR", "COMPLEMENTAR", "V4"),
    row("IND", "PRINCIPAL", "V5"),
    row("ECO", "COMPLEMENTAR", "V2"), row("ECO", "COMPLEMENTAR", "V3"), row("ECO", "COMPLEMENTAR", "V5"),
  ];

  for (const [a, b, direction, infA, infB] of [
    ["PRINCIPAL", "COMPLEMENTAR", "A em % de B", 2, 1],
    ["COMPLEMENTAR", "PRINCIPAL", "B em % de A", 1, 2],
  ] as const) {
    const result = computeFacultyComparison(register, { quadroA: a, quadroB: b });
    assert.equal(result.direction, direction);
    assert.equal(result.total?.percent, 80);
    assert.deepEqual(result.table.map(({ departamento, percent }) => [departamento, percent]), [
      ["DIR", null], ["ECO", 0], ["IND", null], ["INF", null],
    ]);
    assert.ok(facultyComparisonCsv(result).includes(`"INF";${infA};${infB};1;\r\n`));
  }
});

test("cache da comparação usa filtros e grupos efetivos", () => {
  const sample = prepareFacultyComparison([
    { ...row("INF", "PROF PRINCIPAL", "V1"), categoria: "Titular" },
    { ...row("INF", "COMPLEMENTAR", "V2"), categoria: "Associado" },
    { ...row("DIR", "PROF PRINCIPAL", "V3"), situacao: "INATIVO" },
  ]);
  const initial = facultyComparisonCacheScope({ departamento: " INF ", "pagina-comparacao": "2" }, sample);
  const explicit = facultyComparisonCacheScope({
    quadroA: ["PROF PRINCIPAL", "PROF PRINCIPAL"], grupos: "1", centro: "", departamento: "INF",
    situacao: "ATIVO", formato: "zip", quadro: "Ignorado na comparação",
  }, sample);
  assert.deepEqual(explicit, initial);
  assert.notEqual(facultyComparisonCacheScope({ departamento: "INF", grupos: "1" }, sample).key, initial.key);
  assert.notEqual(facultyComparisonCacheScope({ departamento: "INF", situacao: "" }, sample).key, initial.key);
  assert.notEqual(facultyComparisonCacheScope({ departamento: "INF", categoriaA: "Titular" }, sample).key, initial.key);
  const multiple = facultyComparisonCacheScope({ quadroB: ["PROF PRINCIPAL", "COMPLEMENTAR"] }, sample);
  assert.equal(multiple.key,
    facultyComparisonCacheScope({ quadroB: ["COMPLEMENTAR", "PROF PRINCIPAL", "COMPLEMENTAR"] }, sample).key);
  assert.throws(() => facultyComparisonCacheScope({ departamento: ["INF", "DIR"] }, sample), FacultyInputError);
  assert.throws(() => facultyComparisonCacheScope({ categoriaB: "Inválida" }, sample), FacultyInputError);
});

test("exportação da comparação cobre todos os departamentos do recorte", () => {
  const register = Array.from({ length: 27 }, (_, index) =>
    row(`DEP${String(index).padStart(2, "0")}`, "PROF PRINCIPAL", `fixture-link-${index + 1}`));
  const sample = prepareFacultyComparison(register);
  const { scope } = facultyComparisonCacheScope({ "pagina-comparacao": "2", formato: "csv" }, sample);
  const result = computeFacultyComparisonForScope(sample, scope);
  assert.equal(result.total?.a, 27);
  assert.equal(result.table.length, 27);
  assert.equal(facultyComparisonCsv(result).trimEnd().split("\r\n").length, 28);
});
