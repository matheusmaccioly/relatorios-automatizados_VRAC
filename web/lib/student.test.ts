import assert from "node:assert/strict";
import test from "node:test";
import { computeScholarships, computeStudents, type StudentHistory, type StudentSample } from "./student-analyses";
import { computePayments, parsePaymentExtract } from "./student-payments";
import { choicesFor, reconcileStudentFilters, type StudentFacets } from "./student-filter-options";
import { reportCharts } from "./report-charts";
import { scholarshipCharts } from "./scholarship-charts";

const row: StudentHistory = {
  id: "fixture-student-1", periodo: "20262", ingresso: "20261", situacao: "MT",
  centro: "CTC", departamento: "INF", curso: "103", nomeCurso: "Computação", habilitacao: "001",
  nomeHabilitacao: "Geral", turno: "D", nivel: "1", tipoIngresso: "VESTIBULAR",
};
const second = { ...row, id: "fixture-student-2", ingresso: "20262" };
const data: StudentSample = {
  cadastro: [{ id: row.id!, ingresso: "20261" }, { id: second.id, ingresso: null }],
  historico: [
    row, row, second, { ...row, periodo: "20261", situacao: "FO" },
    { ...row, id: "fixture-student-3" },
  ],
  bolsas: [
    { id: row.id, competencia: "2026-07", setor: "SETOR", grupo: "Grupo", tipo: "Bolsa", percentual: 50 },
    { id: row.id, competencia: "2026-08", setor: "SETOR", grupo: "Grupo", tipo: "Bolsa", percentual: null },
  ],
};

test("gráficos do relatório preservam lacunas e mantêm o total de referência fora da pilha", () => {
  const [students] = reportCharts(computeStudents(data, {}).report);
  assert.equal(students.kind, "line");
  assert.deepEqual(students.rows.map(({ values }) => values[2]), [null, null]);
  const [payments] = reportCharts({ id: "pagantes", title: "Pagantes × Bolsistas", metrics: [], notes: [], tables: [{
    id: "matriculados", title: "Matriculados por semestre", headers: ["Semestre", "Total", "Integrais", "Parciais", "Pagantes"],
    rows: [["2026.1", 20, 2, null, 7], ["2026.2", null, 0, null, null]],
  }] });
  assert.equal(payments.kind, "stacked-column");
  assert.deepEqual(payments.rows.map(({ values, reference }) => [values, reference]), [[[7, 2, null], 20], [[null, 0, null], null]]);
});

test("séries acadêmicas deduplicam matrículas e preservam as séries sem cobertura", () => {
  const { report } = computeStudents(data, {});
  assert.deepEqual(report.tables[0].rows, [
    ["2026.1", 0, null, null, 1], ["2026.2", 2, 1, null, 1],
  ]);
  assert.deepEqual(report.tables[2].rows, [["2026.1", "2026.2", 2, null]]);
});

test("filtros de movimentos mudam o numerador da proporção e preservam o denominador", () => {
  const full = computeScholarships(data, { semestre: "20262" }).report;
  const month = computeScholarships(data, { semestre: "20262", competencia: "2026-07" }).report;
  assert.deepEqual(full.metrics.map((item) => item.value), [2, 1, 2, 50]);
  assert.deepEqual(month.metrics.map((item) => item.value), [2, 1, 1, 50]);
  assert.match(full.notes.at(-1)!, /2026-09/u);
  const [entry, proportion, bands] = scholarshipCharts(full);
  assert.deepEqual([entry.kind, proportion.kind, bands.kind], ["stacked-column", "stacked", "bar"]);
  assert.deepEqual(entry.rows, [{ label: "Computação", values: [2] }]);
  assert.deepEqual(proportion.rows[0].values, [1, 1]);
  assert.deepEqual(bands.rows, [{ label: "50%", values: [1] }, { label: "Não informado", values: [1] }]);
});

test("Bolsas ordena cursos pelo total de registros e distingue categorias da origem na legenda", () => {
  const report = computeScholarships(data, { semestre: "20262" }).report;
  const table = report.tables.find((item) => item.id === "academico")!;
  table.rows = [
    ["101 · Direito", "VESTIBULAR", 1, 1, 1],
    ["103 · Computação", "ENEM", 1, 1, 7],
    ["103 · Computação", "enem", 1, 1, 2],
    ["105 · Direito", "", 1, 1, 3],
    ["105 · Direito", null, 1, 1, 1],
  ];
  const [chart] = scholarshipCharts(report);
  assert.equal(chart.reverseStack, true);
  assert.equal(chart.legend, true);
  assert.deepEqual(chart.rows.map((item) => item.label), ["Computação", "105 · Direito", "101 · Direito"]);
  assert.deepEqual(chart.rows[0].values.filter(Boolean).sort((a, b) => (a ?? 0) - (b ?? 0)), [2, 7]);
  assert.ok(chart.labels.includes('ENEM ("ENEM")'));
  assert.ok(chart.labels.includes('ENEM ("enem")'));
  assert.ok(chart.labels.includes("Em branco (texto vazio)"));
  assert.equal(chart.labels.at(-1), "Não informado (nulo)");
});

const paymentsHeader = "recorte\tsemestre\tmatriculados\tmatriculados_integrais\tmatriculados_parciais\tmatriculados_pagantes\tingressantes\tingressantes_integrais\tingressantes_parciais\tingressantes_pagantes";
test("pagantes usa os agregados fornecidos e separa lacunas e base zero", () => {
  const rows = parsePaymentExtract(paymentsHeader +
    "\nINF\t2026.1\t10\t2\t3\t5\t0\t0\t0\t0\nINF\t2027.1\t12\t3\t3\t6\t3\t1\t\t2");
  const { report } = computePayments(rows, {});
  assert.deepEqual(report.tables[0].rows[0], ["2026.1", 10, 2, 3, 5, 20, 30, 50]);
  assert.deepEqual(report.tables[0].rows[1], ["2026.2", null, null, null, null, null, null, null]);
  assert.equal(report.tables[1].rows[0][7], null);
  assert.throws(() => parsePaymentExtract(paymentsHeader + "\nINF\t2026.1\tX\t2\t3\t5\t0\t0\t0\t0"));
});

test("filtros de alunos removem seleções incompatíveis com o novo recorte", () => {
  const fields = [
    { key: "centro", label: "Centro", value: "CTC", all: true, choices: ["CTC", "CCS"].map((value) => ({ value, label: value })) },
    { key: "departamento", label: "Departamento", value: "INF", all: true, choices: ["INF", "ADM"].map((value) => ({ value, label: value })) },
    { key: "curso", label: "Curso", value: "103", all: true, choices: ["101", "103", "padrao"].map((value) => ({ value, label: value })) },
    { key: "competencia", label: "Competência", value: "2026-08", all: true, choices: [] },
    { key: "setor", label: "Setor", value: "VRAC", all: true, choices: [] },
  ];
  const facets: StudentFacets = {
    academic: [
      { centro: "CTC", departamento: "INF", curso: "103", habilitacao: "001" },
      { centro: "CCS", departamento: "ADM", curso: "101", habilitacao: "001" },
    ],
    movements: [{ semestre: "20262", competencia: "2026-08", setor: "VRAC", tipo: "FESP" }],
  };
  const reset = reconcileStudentFilters(fields, facets, {
    centro: "CCS", departamento: "INF", curso: "103", semestre: "20261", competencia: "2026-08", setor: "VRAC",
  });
  assert.deepEqual(reset.reset, ["Departamento", "Curso", "Competência", "Setor"]);
  assert.equal(reset.values.departamento, "");
  assert.equal(reset.values.competencia, "");
  assert.deepEqual(choicesFor(fields[2], reset.values, facets).map(({ value }) => value), ["101", "padrao"]);
});
