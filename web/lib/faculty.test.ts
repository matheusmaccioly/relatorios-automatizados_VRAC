import assert from "node:assert/strict";
import test from "node:test";
import { computeFacultyHistory, facultyHistoryCsv, type HistoryRow } from "./faculty-history";
import { computeFacultyFunctions, facultyFunctionsCsv, type FunctionEvent } from "./faculty-functions";
import { computeFacultyWorkload, facultyWorkloadCsv, workloadIndicator, type WorkloadRow } from "./faculty-workload";
import { computeFacultyComparison, facultyComparisonCsv } from "./faculty-comparison";
import {
  FacultyInputError,
  computeFacultyOverview,
  facultyCsv,
  facultyFilterHref,
  parseFacultyFilters,
  type FacultyRegisterRow,
} from "./faculty";

const register: FacultyRegisterRow[] = [
  { departamento: "ADM", quadro: "PRINCIPAL", situacao: "ATIVO", vinculoId: "A01" },
  { departamento: "ADM", quadro: "PRINCIPAL", situacao: "ATIVO", vinculoId: "A01" },
  { departamento: "ADM", quadro: "HORISTA", situacao: "ATIVO", vinculoId: "A01" },
  { departamento: "ECO", quadro: "PRINCIPAL", situacao: "AFASTADO", vinculoId: "E01" },
  { departamento: "INF", quadro: "COMPLEMENTAR", situacao: "ATIVO", vinculoId: "I01" },
  { departamento: "INF", quadro: "COMPLEMENTAR", situacao: "ATIVO", vinculoId: null },
  { departamento: "OUTRO", quadro: "PRINCIPAL", situacao: "ATIVO", vinculoId: "O01" },
  { departamento: "ELE", quadro: " estagiário ", situacao: "ATIVO", vinculoId: "N01" },
  { departamento: "ELE", quadro: "MONITOR", situacao: "ATIVO", vinculoId: "N02" },
  { departamento: "ELE", quadro: "ADMINISTRATIVO", situacao: "ATIVO", vinculoId: "N03" },
  { departamento: "ELE", quadro: null, situacao: "ATIVO", vinculoId: "N04" },
];

test("exclui quadros administrativos e contabiliza cada vínculo uma vez no total", () => {
  const overview = computeFacultyOverview(register, {});
  assert.equal(overview.filters.situacao, "ATIVO");
  assert.equal(overview.totalVinculos, 3);
  assert.equal(overview.rows.length, 4);
  assert.equal(overview.notices.length, 2);
  assert.deepEqual(overview.byDepartment, [["ADM", 3], ["INF", 1], ["OUTRO", 1]]);
  assert.equal(overview.categoryAvailable, false);
  assert.deepEqual(overview.options.quadros, ["COMPLEMENTAR", "HORISTA", "PRINCIPAL"]);
  assert.ok(overview.options.centros.includes("Centro não informado"));
  assert.equal(computeFacultyOverview(register, { situacao: "" }).totalVinculos, 4);
});

test("aplica os quatro filtros e preserva o mesmo recorte no link e no CSV", () => {
  const overview = computeFacultyOverview(register, {
    centro: "CCS",
    departamento: "ECO",
    quadro: "PRINCIPAL",
    situacao: "AFASTADO",
  });
  assert.deepEqual(overview.rows, [
    { centro: "CCS", departamento: "ECO", quadro: "PRINCIPAL", vinculos: 1 },
  ]);
  assert.equal(overview.totalVinculos, 1);
  assert.equal(
    facultyFilterHref("/vrac/api/docentes/csv", overview.filters),
    "/vrac/api/docentes/csv?centro=CCS&departamento=ECO&quadro=PRINCIPAL&situacao=AFASTADO",
  );
  assert.equal(
    facultyCsv(overview.rows),
    '\uFEFFCentro;Departamento;Quadro;Vínculos\r\n"CCS";"ECO";"PRINCIPAL";1\r\n',
  );
});

test("distingue recorte vazio de filtros incompatíveis ou repetidos", () => {
  const overview = computeFacultyOverview(register, { quadro: "HORISTA", situacao: "AFASTADO" });
  assert.deepEqual(overview.rows, []);
  assert.throws(
    () => computeFacultyOverview(register, { centro: "CTC", departamento: "ECO" }),
    FacultyInputError,
  );
  assert.throws(
    () => parseFacultyFilters({ departamento: ["ECO", "INF"] }),
    FacultyInputError,
  );
});

test("CSV preserva aspas e separador e neutraliza fórmulas", () => {
  assert.ok(
    facultyCsv([{ centro: "CCS", departamento: "=Teste", quadro: 'A;"B"', vinculos: 1 }])
      .includes(`"CCS";"'=Teste";"A;""B""";1\r\n`),
  );
});

test("comparação conta vínculos distintos e só calcula participação com inclusão", () => {
  const subset = computeFacultyComparison(register, { quadroA: "HORISTA" });
  assert.deepEqual(subset.total, { a: 1, b: 3, ambos: 1, percent: 100 / 3 });
  const unrelated = computeFacultyComparison(register, { quadroA: "PRINCIPAL", quadroB: "COMPLEMENTAR" });
  assert.deepEqual(unrelated.total, { a: 2, b: 1, ambos: 0, percent: null });
  assert.match(facultyComparisonCsv(unrelated), /"INF";0;1;0;\r\n/u);
});

test("comparação aplica categoria e diferencia ausência de recorte de um grupo vazio", () => {
  const withCategories = register.map((row) => ({ ...row, categoria: row.departamento === "INF" ? "Auxiliar" : "Titular" }));
  const filtered = computeFacultyComparison(withCategories, { categoriaA: "Auxiliar", centro: "CTC" });
  assert.deepEqual(filtered.total, { a: 1, b: 1, ambos: 1, percent: 100 });
  const empty = computeFacultyComparison(withCategories, { centro: "CTC", situacao: "AFASTADO" });
  assert.equal(empty.total, null);
});

test("histórico deduplica pessoas por semestre e separa zero de mês ausente", () => {
  const row: HistoryRow = {
    departamento: "INF", competencia: "2026-01", pessoaId: "fixture-person-1",
    quadro: "PROF PRINCIPAL", categoria: "Titular", situacao: "A", lote: "3", afastamento: null,
  };
  const source = [
    row, { ...row, competencia: "2026-06", quadro: "PROF QCI", lote: "4" },
    { ...row, competencia: "2026-07", pessoaId: "fixture-person-2", lote: "1" },
    { ...row, competencia: "2026-07", pessoaId: "fixture-person-3", afastamento: "A4" },
    { ...row, competencia: "2026-07", pessoaId: "fixture-person-4", situacao: "F" },
    { ...row, competencia: "2026-08", departamento: "ECO", lote: "7" },
    { ...row, competencia: "2026-07", departamento: "ECO" },
  ];
  const result = computeFacultyHistory(source, { departamento: "INF", quadro: "PROF QCI" });
  const [first, second] = result.table;
  assert.equal(first.total, 1);
  assert.equal(first.quadro, 1);
  assert.equal(first.present, 3);
  assert.equal(first.months[1].total, null);
  assert.equal(first.months[6].total, 0);
  assert.deepEqual(result.reportCadres, ["PROF QCI"]);
  assert.deepEqual(first.months[1].presences, [null]);
  assert.deepEqual(first.months[6].presences, [0]);
  const unfiltered = computeFacultyHistory(source, { departamento: "INF" }).table[0];
  assert.equal(unfiltered.total, 1);
  assert.deepEqual(unfiltered.presences, [1, 1]);
  const missingCadre = computeFacultyHistory(source, { departamento: "INF", quadro: "PROF QCP" });
  assert.deepEqual(missingCadre.reportCadres, ["PROF QCP"]);
  assert.deepEqual(missingCadre.table[0].months[0].presences, [0]);
  assert.deepEqual(missingCadre.table[0].months[1].presences, [null]);
  assert.equal(second.expected, 5);
  assert.equal(second.total, null);
  assert.match(facultyHistoryCsv(result), /"2026-07";0/u);
  assert.match(facultyHistoryCsv(result), /"2026-02";;"";"";/u);
  assert.throws(() => computeFacultyHistory(source, { inicio: "2026.2", fim: "2026.1" }), FacultyInputError);
});

test("gratificações distinguem vínculos, lançamentos e dupla função do cadastro", () => {
  const cadastro = [
    { departamento: "INF", quadro: "PRINCIPAL", situacao: "ATIVO", categoria: "Titular", vinculoId: "fixture-link-1", duplaFuncao: "S" },
    { departamento: "CTC", quadro: "PRINCIPAL", situacao: "ATIVO", categoria: "Titular", vinculoId: "fixture-link-2", duplaFuncao: "N" },
    { departamento: "INF", quadro: "PRINCIPAL", situacao: "AFASTADO", categoria: "Titular", vinculoId: "fixture-link-3", duplaFuncao: "S" },
  ];
  const first: FunctionEvent = {
    vinculoId: "fixture-link-2", competencia: "2026-07",
    distribuicao: "ECO", gratificacao: "GRATIFICAÇÃO DE FUNÇÃO", papel: "Coordenação",
  };
  const source = [
    first,
    { ...first, papel: "Direção" },
    { ...first, competencia: "2026-08" },
    { ...first, vinculoId: "fixture-link-3" },
  ];
  const result = computeFacultyFunctions(cadastro, source, { inicio: "2026.1", fim: "2026.1" });
  assert.deepEqual(result.totals, { vinculos: 1, registros: 2, dupla: 1 });
  assert.deepEqual(result.summary[1].rows, [{ label: "CTC", vinculos: 1, registros: 2 }]);
  assert.deepEqual(result.byCadre[0].months, [{ label: "2026-07", vinculos: 1, registros: 2 }]);
  assert.equal(result.events[0].distribuicao, "ECO");
  assert.match(facultyFunctionsCsv(result, "eventos"), /"CTC";"ECO"/u);
  assert.match(facultyFunctionsCsv(result, "resumo"), /"Total";"Gratificações";1;2/u);
  assert.deepEqual(computeFacultyFunctions(cadastro, source, { departamento: "INF" }).totals,
    { vinculos: 0, registros: 0, dupla: 1 });
  assert.throws(() => computeFacultyFunctions(cadastro, source, { inicio: "2026.2", fim: "2026.1" }), FacultyInputError);
});

test("carga horária usa a fonte dedicada, distingue nulo de zero e sinaliza contrato conflitante", () => {
  const cadastro = [
    { departamento: "INF", quadro: "PRINCIPAL", situacao: "ATIVO", categoria: "Titular", vinculoId: "fixture-link-1" },
    { departamento: "INF", quadro: "HORISTA", situacao: "ATIVO", categoria: "Titular", vinculoId: "fixture-link-2" },
    { departamento: "INF", quadro: "HORISTA", situacao: "AFASTADO", categoria: "Titular", vinculoId: "fixture-link-3" },
  ];
  const first: WorkloadRow = {
    vinculoId: "fixture-link-1", semestre: "2026.2", quadro: "PRINCIPAL", horasReais: 30, chContratada: 40,
  };
  const result = computeFacultyWorkload(cadastro, [
    first, { ...first, horasReais: null, chContratada: 42 },
    { ...first, vinculoId: "fixture-link-2", horasReais: 0 },
    { ...first, vinculoId: "fixture-link-3", horasReais: 20 },
    { ...first, semestre: "2026.1", horasReais: 200 },
  ], [{
    vinculoId: "fixture-link-1", semestre: "2026.2", oferta: "ELE", disciplina: "ELE1000",
    nome: "Disciplina fictícia", turma: "A", nivel: "GRD", creditos: 4, chNaDisciplina: 60, vagasOcupadas: 0,
  }], {});
  assert.deepEqual(result.totals, { vinculos: 2, real: 30, semLinha: 0, nulos: 0, parciais: 1 });
  assert.equal(result.details[0].coverage, "Parcial");
  assert.equal(result.details[0].contracted, null);
  assert.equal(result.details[0].conflict, true);
  assert.equal(result.details[1].real, 0);
  assert.match(facultyWorkloadCsv(result, "docentes"), /30;;"Resultados distintos";"Parcial";"Sim"/u);
  assert.match(facultyWorkloadCsv(result, "turmas"), /"INF";"ELE".*;4;60;0/u);
});

test("indicador de CH preserva limites documentados, lacunas e quadros sem equivalência", () => {
  assert.equal(workloadIndicator(7, "principal"), "Dentro do esperado");
  assert.equal(workloadIndicator(44, "PRINCIPAL"), "Dentro do esperado");
  assert.equal(workloadIndicator(45, "PRINCIPAL"), "Acima do necessário");
  assert.equal(workloadIndicator(15, "COMPLEMENTAR TEMPO INTEGRAL"), "Abaixo do necessário");
  assert.match(workloadIndicator(31, "COMPLEMENTAR TEMPO PARCIAL"), /^Muito acima/u);
  assert.equal(workloadIndicator(180, "COMPLEMENTAR"), "Sem regra definida");
  assert.equal(workloadIndicator(null, "PRINCIPAL"), "Sem CH (em branco)");
});
