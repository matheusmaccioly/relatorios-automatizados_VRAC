import assert from "node:assert/strict";
import test from "node:test";
import {
  computeScholarships, computeScholarshipsForScope, computeStudents, prepareScholarshipFilters, selectScholarshipScope,
  type StudentHistory, type StudentSample,
} from "./student-analyses";
import { computePayments, computePaymentsForScope, parsePaymentExtract, preparePaymentSample, selectPaymentScope } from "./student-payments";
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

test("Análise Geral inclui semestres sem histórico e mantém a lacuna nas variações", () => {
  const sample: StudentSample = {
    cadastro: data.cadastro,
    historico: [
      { ...row, periodo: "20261" },
      { ...second, periodo: "20271", ingresso: "20271" },
      { ...second, periodo: "20272", ingresso: "20271", situacao: "TD" },
    ],
    bolsas: data.bolsas,
  };
  const { filters, report } = computeStudents(sample, {});
  const periods = filters.find(({ key }) => key === "inicio")!.choices;
  assert.deepEqual(periods.map(({ value }) => value), ["20261", "20262", "20271", "20272"]);
  assert.deepEqual(report.tables[0].rows, [
    ["2026.1", 1, null, null, 1],
    ["2026.2", null, null, null, null],
    ["2027.1", 1, null, null, 1],
    ["2027.2", 0, null, null, 0],
  ]);
  assert.deepEqual(report.tables[1].rows[1], ["103 · Computação", "2026.2", null, null, null, null]);
  assert.deepEqual(report.tables[2].rows, [
    ["2026.1", "2026.2", null, null],
    ["2026.2", "2027.1", null, null],
    ["2027.1", "2027.2", -1, -100],
  ]);
  assert.equal(reportCharts(report)[0].rows[1].label, "2026.2");
  assert.deepEqual(reportCharts(report)[0].rows[1].values, [null, null, null, null]);
  assert.ok(report.notes.some((note) => note.startsWith("Semestres sem registros")));

  const gap = computeStudents(sample, { inicio: "20262", fim: "20262" }).report;
  assert.deepEqual(gap.tables[0].rows, [["2026.2", null, null, null, null]]);
  assert.deepEqual(gap.tables[2].rows, []);
  assert.throws(() => computeStudents(sample, { inicio: "20252" }), /Selecione um recorte disponível/u);
  assert.throws(() => computeScholarships(sample, { semestre: "20262" }), /Selecione um recorte disponível/u);
});

test("dupla diplomação informa ingresso mesmo num semestre sem histórico", () => {
  const sample: StudentSample = {
    cadastro: data.cadastro,
    historico: [
      { ...row, periodo: "20261" },
      { ...second, periodo: "20271", tipoIngresso: "Dupla Diplomação" },
    ],
    bolsas: [],
  };
  const { report } = computeStudents(sample, { inicio: "20262", fim: "20262" });
  assert.deepEqual(report.tables[0].rows, [["2026.2", null, null, null, 1]]);
  assert.deepEqual(report.tables[1].rows, [["103 · Computação", "2026.2", null, null, null, 1]]);
});

test("séries por curso preservam matrículas sobrepostas e deixam Formados sem dados com FR/TD no histórico", () => {
  const otherCourse = { curso: "204", nomeCurso: "Estatística" };
  const dualDegree = { ...second, ingresso: "20261", tipoIngresso: "Dupla Diplomação" };
  const futureEnrollment = { ...row, id: "fixture-student-3", ingresso: "20262", ...otherCourse };
  const sample: StudentSample = {
    cadastro: [
      { id: row.id!, ingresso: "20251" }, { id: second.id, ingresso: null },
      { id: futureEnrollment.id, ingresso: "20271" },
    ],
    historico: [
      { ...row, periodo: "20252", situacao: "FR" }, { ...row, periodo: "20261" },
      { ...row, situacao: "TD" }, { ...row, ...otherCourse, situacao: "FR" },
      dualDegree, { ...dualDegree, ...otherCourse }, futureEnrollment,
      { ...futureEnrollment, situacao: "MC", nomeCurso: "Estatística (novo nome)" },
    ],
    bolsas: [
      { ...data.bolsas[0], id: null, competencia: "2026-01" },
      { ...data.bolsas[0], id: second.id },
    ],
  };
  const { report } = computeStudents(sample, { inicio: "20261", fim: "20262" });
  assert.deepEqual(report.tables[0].rows, [
    ["2026.1", 1, 0, null, 2], ["2026.2", 1, 1, null, 1],
  ]);
  assert.deepEqual(report.tables[1].rows, [
    ["103 · Computação", "2026.1", 1, 0, null, 2],
    ["103 · Computação", "2026.2", 1, 1, null, 0],
    ["204 · Estatística", "2026.1", null, null, null, 1],
    ["204 · Estatística", "2026.2", 1, 1, null, 1],
  ]);
  assert.deepEqual(report.tables[2].rows, [["2026.1", "2026.2", 0, 0]]);
  assert.deepEqual(reportCharts(report)[0].rows.map(({ values }) => values[2]), [null, null]);
  assert.match(report.notes.join(" "), /fonte do cadastro e o tratamento do código FO aguardam confirmação/u);

  const withFoOutsideCourse = { ...sample, historico: [...sample.historico, { ...row, situacao: "FO" }] };
  const filtered = computeStudents(withFoOutsideCourse, { curso: otherCourse.curso, inicio: "20262", fim: "20262" }).report;
  assert.deepEqual(filtered.tables[0].rows, [["2026.2", 1, 1, null, 1]]);
  assert.deepEqual(filtered.tables[1].rows, [["204 · Estatística", "2026.2", 1, 1, null, 1]]);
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

test("Bolsas usa o mesmo recorte para a seleção padrão e a exportação explícita", () => {
  const filters = prepareScholarshipFilters(data);
  const page = selectScholarshipScope(filters, {});
  const download = selectScholarshipScope(filters, {
    semestre: "20262", departamento: "", competencia: "", setor: "", tipo: "", formato: "zip", tabela: "mes",
  });
  assert.deepEqual(download, page);
  const month = selectScholarshipScope(filters, { semestre: "20262", competencia: "2026-07" });
  assert.notDeepEqual(month.filters, page.filters);
  assert.deepEqual(computeScholarshipsForScope(data, download).report.tables.find(({ id }) => id === "mes")?.rows,
    [["2026-07", 1], ["2026-08", 1]]);
  assert.throws(() => selectScholarshipScope(filters, { setor: ["SETOR", "SETOR"] }), /Selecione um recorte/u);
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
test("Pagantes × Bolsistas mantém a série completa ao resolver os filtros de uma página ou download", () => {
  const years = Array.from({ length: 15 }, (_, index) => 2012 + index);
  const rows = years.flatMap((year) => [1, 2].map((semester) =>
    ["TODOS", `${year}.${semester}`, 10, 12, 3, 4, 4, 1, "", 5].join("\t")));
  const sample = preparePaymentSample(parsePaymentExtract([paymentsHeader, ...rows].join("\n")));
  const page = selectPaymentScope(sample, { "pagina-matriculados": "2" });
  const download = selectPaymentScope(sample,
    { recorte: "TODOS", curso: "", inicio: "20121", fim: "20262", formato: "csv", tabela: "matriculados" });
  assert.deepEqual(download, page);
  assert.notDeepEqual(selectPaymentScope(sample, { fim: "20261" }).filters, page.filters);
  assert.throws(() => selectPaymentScope(sample, { fim: ["20262", "20262"] }), /Selecione um recorte/u);
  const { report } = computePaymentsForScope(sample, download);
  assert.deepEqual(report.tables.map(({ rows }) => rows.length), [30, 30]);
  assert.equal(report.tables[0].rows.at(-1)?.[5], 120);
});

test("pagantes usa os agregados fornecidos e separa lacunas e base zero", () => {
  const rows = parsePaymentExtract(paymentsHeader +
    "\nINF\t2026.1\t10\t2\t3\t5\t0\t0\t0\t0\nINF\t2027.1\t12\t3\t3\t6\t3\t1\t\t2");
  const { report } = computePayments(rows, {});
  assert.deepEqual(report.tables[0].rows[0], ["2026.1", 10, 2, 3, 5, 20, 30, 50]);
  assert.deepEqual(report.tables[0].rows[1], ["2026.2", null, null, null, null, null, null, null]);
  assert.equal(report.tables[1].rows[0][7], null);
  assert.throws(() => parsePaymentExtract(paymentsHeader + "\nINF\t2026.1\tX\t2\t3\t5\t0\t0\t0\t0"));
});

test("pagantes preserva grupos acima do total e só calcula percentuais com base positiva", () => {
  const rows = parsePaymentExtract([
    paymentsHeader,
    ["ADM", "2026.1", 10, 12, 3, 4, 4, 1, null, 5].join("\t"),
    ["ADM", "2026.2", 0, 1, 0, null, null, 2, null, 1].join("\t"),
  ].join("\n"));
  const { report } = computePayments(rows, {});
  assert.deepEqual(report.tables[0].rows, [
    ["2026.1", 10, 12, 3, 4, 120, 30, 40],
    ["2026.2", 0, 1, 0, null, null, null, null],
  ]);
  assert.deepEqual(report.tables[1].rows, [
    ["2026.1", 4, 1, null, 5, 25, null, 125],
    ["2026.2", null, 2, null, 1, null, null, null],
  ]);
  assert.deepEqual(reportCharts(report)[0].rows[0], { label: "2026.1", values: [4, 12, 3], reference: 10 });
  assert.match(report.notes.join(" "), /percentuais acima de 100%/u);
});

test("pagantes concilia cada medida por curso em todos os semestres, inclusive os ausentes no agregado", () => {
  const header = paymentsHeader.replace("semestre\t", "semestre\tcurso\t");
  const counts = [10, 12, 3, 4, 4, 1, null, 5];
  const base = [
    header,
    ["ADM", "2026.1", "", ...counts].join("\t"),
    ["CCS", "2026.1", "", ...counts].join("\t"),
    ["ADM", "2026.1", "Administração", ...counts].join("\t"),
  ];
  const courseRow = (values: (number | null)[]) => ["ADM", "2026.2", "Administração", ...values].join("\t");
  const missing = Array<null>(8).fill(null);
  const rows = parsePaymentExtract([...base, courseRow(missing)].join("\n"));
  const { report } = computePayments(rows, { recorte: "CCS", curso: "Administração" });
  assert.deepEqual(report.tables[0].rows[0], ["2026.1", 10, 12, 3, 4, 120, 30, 40]);

  // Uma linha toda ausente é compatível com a lacuna. Zero é uma contagem informada.
  assert.throws(() => parsePaymentExtract([...base, courseRow([0, ...missing.slice(1)])].join("\n")),
    /Totais por curso divergentes/u);
  assert.throws(() => parsePaymentExtract([
    ...base,
    ["ADM", "2026.2", "", ...counts].join("\t"),
    courseRow(counts),
  ].join("\n")), /Totais por curso divergentes/u);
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
