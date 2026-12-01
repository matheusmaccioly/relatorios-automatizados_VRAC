import assert from "node:assert/strict";
import test from "node:test";
import { FacultyInputError, type FacultyRegisterRow } from "./faculty";
import {
  computeFacultyWorkload, computeFacultyWorkloadSummary, facultyWorkloadCacheScope, facultyWorkloadClassesFromSummary,
  facultyWorkloadCsv, facultyWorkloadDefaults, selectFacultyWorkloadClasses,
  type TeachingAllocation, type WorkloadRow,
} from "./faculty-workload";

const member: FacultyRegisterRow = {
  departamento: "INF", quadro: "PRINCIPAL", situacao: "ATIVO", categoria: "Titular", vinculoId: "fixture-link-1",
};
const hours: WorkloadRow = {
  vinculoId: "fixture-link-1", semestre: "2026.2", quadro: "PRINCIPAL", horasReais: 0, chContratada: 10,
};
const allocation: TeachingAllocation = {
  vinculoId: "fixture-link-2", semestre: "2026.2", oferta: "ELE", disciplina: "ELE1000", nome: null,
  turma: "A", nivel: "GRD", creditos: 4, chNaDisciplina: 60, vagasOcupadas: 0,
};

test("carga identifica lacunas de cobertura e conserva turmas sem registro de horas", () => {
  const register = [member,
    { ...member, vinculoId: "fixture-link-2" },
    { ...member, vinculoId: "fixture-link-3" },
    { ...member, vinculoId: "fixture-link-4" },
    { ...member, vinculoId: "fixture-link-5", quadro: "MONITOR" },
    { ...member, vinculoId: null },
  ];
  const result = computeFacultyWorkload(register, [
    hours,
    { ...hours, vinculoId: "fixture-link-2", semestre: "2026.1", horasReais: 90 },
    { ...hours, vinculoId: "fixture-link-3", horasReais: 8 },
    { ...hours, vinculoId: "fixture-link-3", horasReais: null },
    { ...hours, vinculoId: "fixture-link-4", horasReais: null },
    { ...hours, vinculoId: "fixture-link-5", horasReais: 50 },
  ], [allocation, { ...allocation, semestre: "2026.1" }], { departamento: "INF", semestre: "2026.2" });

  assert.deepEqual(result.totals, { vinculos: 4, real: 8, semLinha: 1, nulos: 1, parciais: 1 });
  const detail = (id: string) => result.details.find((row) => row.id === id)!;
  assert.equal(detail("fixture-link-1").real, 0);
  assert.equal(detail("fixture-link-1").coverage, "Informado");
  assert.equal(detail("fixture-link-2").real, null);
  assert.equal(detail("fixture-link-2").indicator, null);
  assert.equal(detail("fixture-link-2").coverage, "Sem linha na fonte");
  assert.deepEqual(detail("fixture-link-2").classes, [allocation]);
  assert.equal(detail("fixture-link-3").coverage, "Parcial");
  assert.equal(detail("fixture-link-4").coverage, "Nulo na fonte");
  assert.ok(result.distributions.every(({ rows }) => rows.reduce((total, row) => total + row.count, 0) === 3));
  assert.match(facultyWorkloadCsv(result, "docentes"), /"fixture-link-2";"INF";"PRINCIPAL";"Titular";;;;"Sem linha na fonte";"Não"/u);
  assert.match(facultyWorkloadCsv(result, "turmas"), /"2026\.2";"fixture-link-2";"INF";"ELE";"ELE1000"/u);
});

test("quadro da carga prevalece quando há linha e o quadro cadastral cobre apenas vínculos sem linha", () => {
  const register = [member, { ...member, vinculoId: "fixture-link-2", quadro: "COMPLEMENTAR" }];
  const source = [{ ...hours, quadro: "HORISTA", horasReais: 10 }];
  const classes = [allocation];
  const principal = computeFacultyWorkload(register, source, classes, { quadro: "PRINCIPAL" });
  const horista = computeFacultyWorkload(register, source, classes, { quadro: "HORISTA" });
  const complementar = computeFacultyWorkload(register, source, classes, { quadro: "COMPLEMENTAR" });

  assert.deepEqual(principal.totals, { vinculos: 0, real: null, semLinha: 0, nulos: 0, parciais: 0 });
  assert.deepEqual(horista.totals, { vinculos: 1, real: 10, semLinha: 0, nulos: 0, parciais: 0 });
  assert.deepEqual(complementar.totals, { vinculos: 1, real: null, semLinha: 1, nulos: 0, parciais: 0 });
  assert.deepEqual(complementar.details[0].classes, classes);
});

test("o semestre pode existir só no Planejamento e a amostra sem semestre não informa cobertura", () => {
  const register = [{ ...member, vinculoId: "fixture-link-2" }];
  const classes = [{ ...allocation, semestre: "2027.1" }];
  const result = computeFacultyWorkload(register, [], classes, {});
  const unavailable = computeFacultyWorkload(register, [], [], {});

  assert.equal(result.filters.semestre, "2027.1");
  assert.deepEqual(result.totals, { vinculos: 1, real: null, semLinha: 1, nulos: 0, parciais: 0 });
  assert.deepEqual(result.details[0].classes, classes);
  assert.deepEqual(unavailable.totals, { vinculos: null, real: null, semLinha: null, nulos: null, parciais: null });
});

test("resumo e detalhe sob demanda usam o mesmo recorte das exportações de carga", () => {
  const register = [
    member,
    { ...member, vinculoId: "fixture-link-2" },
    { ...member, vinculoId: "fixture-link-3", departamento: "ELE" },
  ];
  const laterClass = { ...allocation, turma: "Z" };
  const unrelated = { ...allocation, vinculoId: "fixture-link-3" };
  const classes = [laterClass, unrelated, { ...allocation, semestre: "2026.1" }, allocation];
  const raw = { departamento: "INF", semestre: "2026.2" };
  const full = computeFacultyWorkload(register, [hours], classes, raw);
  const summary = computeFacultyWorkloadSummary(register, [hours], classes, raw);

  assert.deepEqual(summary, {
    ...full,
    details: full.details.map(({ classes: detail, ...row }) => ({ ...row, classCount: detail.length })),
  });
  assert.deepEqual(
    selectFacultyWorkloadClasses(register, [hours], classes, raw, "fixture-link-2"),
    [allocation, laterClass],
  );
  assert.deepEqual(selectFacultyWorkloadClasses(register, [hours], classes, raw, "fixture-link-1"), []);
  assert.equal(selectFacultyWorkloadClasses(register, [hours], classes, raw, "fixture-link-3"), null);
  assert.deepEqual(facultyWorkloadClassesFromSummary(summary, classes, "fixture-link-2"), [allocation, laterClass]);
  assert.deepEqual(facultyWorkloadClassesFromSummary(summary, classes, "fixture-link-1"), []);
  assert.equal(facultyWorkloadClassesFromSummary(summary, classes, "fixture-link-3"), null);
});

test("cache de carga usa o recorte efetivo e descarta parâmetros de apresentação", () => {
  const defaults = facultyWorkloadDefaults([member], [hours], [{ ...allocation, semestre: "2027.1" }]);
  assert.deepEqual(defaults, { situacao: "ATIVO", semestre: "2027.1" });

  const { key, scope } = facultyWorkloadCacheScope({ departamento: " INF ", "pagina-docentes-carga": "2" }, defaults);
  assert.deepEqual(scope, { centro: "", departamento: "INF", situacao: "ATIVO", quadro: "", categoria: "", semestre: "2027.1" });
  assert.equal(facultyWorkloadCacheScope({ departamento: "INF", semestre: "", tabela: "turmas" }, defaults).key, key);
  assert.equal(facultyWorkloadCacheScope({
    situacao: "ATIVO", semestre: "2027.1", departamento: "INF", formato: "zip", vinculoId: "fixture-link-1",
  }, defaults).key, key);
  assert.notEqual(facultyWorkloadCacheScope({ departamento: "INF", situacao: "" }, defaults).key, key);
  assert.notEqual(facultyWorkloadCacheScope({ departamento: "INF", semestre: ["2027.1", "2027.1"] }, defaults).key, key);
  assert.throws(() => facultyWorkloadCacheScope({ departamento: ["INF", "INF"] }, defaults), FacultyInputError);
});
