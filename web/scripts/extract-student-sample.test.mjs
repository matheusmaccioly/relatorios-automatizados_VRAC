import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const seed = `
INSERT INTO dbo.V_SAU_ALUNO_PRINCIPAL (NOMATALU, [PERÍODO_INGRESSO]) VALUES
  (240, 20242), (120, 20251), (240, 20241);

INSERT INTO dbo.V_SAU_PERIODO_SITUACAO (MATRICULA, PERIODO_ALUNO, PERIODO_INGRESSO, SITUACAO_PERIODO, COD_DEPTO, DS_CENTRO, COD_CURSO, DS_CURSO, COD_HABILITACAO, DS_HABILITACAO, COD_TURNO, NIVEL, DS_TIPO_INGRESSO) VALUES
  (240, 20251, 20241, 'MT', 'ADM', 'Centro fictício', '101', 'Curso fictício', '', '', 'D', 'G', 'Vestibular'),
  (120, 20251, 20251, 'MT', 'ADM', 'Centro fictício', '101', 'Curso fictício', '', '', 'D', 'G', 'Vestibular'),
  (999, 20251, 20251, 'MT', 'ADM', 'Centro fictício', '101', 'Curso fictício', '', '', 'D', 'G', 'Vestibular');

INSERT INTO dbo.v_bolsa_total (MATRICULA, ANO_MOV_BOLSA, MES_MOV_BOLSA, SETOR, DESC_GRUPO_BOLSA, DESC_BOLSA, PERC_BOLSA) VALUES
  (240, '2025', '02', 'ADM', 'Acadêmica', N'Bolsa fictícia', 50),
  (240, '2025', '02', 'ADM', 'Acadêmica', N'Bolsa fictícia', 50),
  (120, '2025', '03', 'ADM', 'Acadêmica', N'Bolsa fictícia', 100),
  (999, '2025', '03', 'ADM', 'Acadêmica', N'Bolsa fictícia', 25);
`;

test("extração preserva as contagens e os IDs com matrículas repetidas no cadastro", (t) => {
  const temp = mkdtempSync(join(tmpdir(), "vrac-extract-student-"));
  const source = join(temp, "dados-ficticios.sql");
  const output = join(temp, "alunos.json");
  t.after(() => {
    rmSync(output, { force: true });
    rmSync(source, { force: true });
    rmdirSync(temp);
  });
  writeFileSync(source, seed);

  execFileSync(process.execPath, [
    fileURLToPath(new URL("./extract-student-sample.mjs", import.meta.url)),
    source,
    output,
  ], { stdio: "pipe" });

  const { cadastro, historico, bolsas } = JSON.parse(readFileSync(output, "utf8"));
  assert.deepEqual(
    [cadastro.length, historico.length, bolsas.length],
    [3, 3, 4],
  );
  assert.deepEqual(
    cadastro.map(({ ingresso, id }) => [ingresso, id]).sort(),
    [["20241", "fixture-student-2"], ["20242", "fixture-student-2"], ["20251", "fixture-student-1"]],
  );
  assert.deepEqual(
    historico.map(({ ingresso, id }) => [ingresso, id]).sort(),
    [["20241", "fixture-student-2"], ["20251", null], ["20251", "fixture-student-1"]],
  );
  assert.ok(bolsas.some(({ percentual, id }) => percentual === 100 && id === "fixture-student-1"));
  assert.ok(bolsas.some(({ percentual, id }) => percentual === 25 && id === null));

  const movements = bolsas.filter(({ id }) => id === "fixture-student-2");
  assert.equal(movements.length, 2);
  assert.deepEqual(movements[0], movements[1]);
});
