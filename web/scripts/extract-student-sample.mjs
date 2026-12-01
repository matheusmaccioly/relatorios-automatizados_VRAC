import { readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const [seed, output] = process.argv.slice(2);
if (!seed || !output) throw new Error("Informe dados-ficticios.sql e o caminho do novo JSON.");
const source = readFileSync(seed, "utf8");
const db = new DatabaseSync(":memory:");
for (const table of ["V_SAU_PERIODO_SITUACAO", "V_SAU_ALUNO_PRINCIPAL", "v_bolsa_total"]) {
  const insert = source.match(new RegExp("INSERT INTO dbo\\." + table + " \\(([^\\r\\n]+)\\) VALUES\\s*([\\s\\S]+?);", "u"));
  if (!insert) throw new Error("Tabela fictícia ausente: " + table);
  db.exec("CREATE TABLE " + table + " (" + insert[1] + ")");
  db.exec("INSERT INTO " + table + " VALUES " + insert[2].replace(/\bN'/gu, "'"));
}
// Uma linha por matrícula no mapa evita multiplicar os registros nas junções.
const ids = `WITH ids AS (
  SELECT NOMATALU, 'fixture-student-' || DENSE_RANK() OVER (ORDER BY NOMATALU) AS id
  FROM (SELECT DISTINCT NOMATALU FROM V_SAU_ALUNO_PRINCIPAL)
)`;
const cadastro = db.prepare(ids + `
  SELECT i.id, CAST(c.[PERÍODO_INGRESSO] AS TEXT) AS ingresso
  FROM V_SAU_ALUNO_PRINCIPAL c JOIN ids i USING (NOMATALU)
`).all();
const historico = db.prepare(ids + `
  SELECT i.id, CAST(h.PERIODO_ALUNO AS TEXT) AS periodo, CAST(h.PERIODO_INGRESSO AS TEXT) AS ingresso,
         TRIM(h.SITUACAO_PERIODO) AS situacao, TRIM(h.COD_DEPTO) AS departamento, TRIM(h.DS_CENTRO) AS centro,
         TRIM(h.COD_CURSO) AS curso, TRIM(h.DS_CURSO) AS nomeCurso,
         TRIM(h.COD_HABILITACAO) AS habilitacao, TRIM(h.DS_HABILITACAO) AS nomeHabilitacao,
         TRIM(h.COD_TURNO) AS turno, TRIM(h.NIVEL) AS nivel, TRIM(h.DS_TIPO_INGRESSO) AS tipoIngresso
  FROM V_SAU_PERIODO_SITUACAO h LEFT JOIN ids i ON i.NOMATALU = h.MATRICULA
`).all();
const bolsas = db.prepare(ids + `
  SELECT i.id, TRIM(b.ANO_MOV_BOLSA) || '-' || TRIM(b.MES_MOV_BOLSA) AS competencia,
         TRIM(b.SETOR) AS setor, TRIM(b.DESC_GRUPO_BOLSA) AS grupo,
         TRIM(b.DESC_BOLSA) AS tipo, b.PERC_BOLSA AS percentual
  FROM v_bolsa_total b LEFT JOIN ids i ON i.NOMATALU = b.MATRICULA
`).all();
writeFileSync(output, JSON.stringify({ cadastro, historico, bolsas }, null, 2), { flag: "wx" });
console.log(`${cadastro.length} cadastros, ${historico.length} registros acadêmicos e ${bolsas.length} movimentos de bolsa.`);
