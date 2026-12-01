import assert from "node:assert/strict";
import test from "node:test";
import { detailPageHref, paginateDetail } from "./detail-pagination";

test("paginação de detalhe conserva a ordem e retorna só as linhas da página", () => {
  const rows = Array.from({ length: 62 }, (_, index) => index + 1);
  const first = paginateDetail(rows, "turmas", {});
  const second = paginateDetail(rows, "turmas", { "pagina-turmas": "2" });
  const last = paginateDetail(rows, "turmas", { "pagina-turmas": "3" });

  assert.equal(first.requested, false);
  assert.equal(first.totalPages, 3);
  assert.equal(second.requested, true);
  assert.equal(second.totalRows, 62);
  assert.deepEqual([second.firstRow, second.lastRow], [26, 50]);
  assert.deepEqual([last.firstRow, last.lastRow], [51, 62]);
  assert.deepEqual([...first.rows, ...second.rows, ...last.rows], rows);
});

test("páginas inválidas voltam ao início e páginas acima da cobertura ficam na última", () => {
  const rows = Array.from({ length: 40 }, (_, index) => index);
  for (const value of ["-2", "0", "2.5", "1e3", "9999999999999999", ["2", "3"]]) {
    const page = paginateDetail(rows, "eventos", { "pagina-eventos": value });
    assert.equal(page.current, 1);
    assert.equal(page.requested, false);
  }
  const last = paginateDetail(rows, "eventos", { "pagina-eventos": "20" });
  assert.equal(last.current, 2);
  assert.deepEqual([last.firstRow, last.lastRow], [26, 40]);
  const empty = paginateDetail([], "eventos", { "pagina-eventos": "2" });
  assert.deepEqual([empty.current, empty.firstRow, empty.lastRow, empty.rows], [1, 0, 0, []]);
});

test("link usa os filtros já aplicados, preserva páginas independentes e volta à tabela", () => {
  const page = paginateDetail(Array(60).fill(null), "comparacao", {});
  const href = detailPageHref("/vrac/docentes/comparacao",
    "departamento=INF&situacao=ATIVO&grupos=1&quadroA=PRINCIPAL&quadroA=HORISTA",
    {
      "pagina-comparacao": "1", "pagina-outra": "3", "pagina-invalida": ["4", "5"],
      departamento: "DIR", formato: "csv",
    }, page, 2);
  const url = new URL(href, "http://127.0.0.1");
  assert.equal(url.pathname, "/vrac/docentes/comparacao");
  assert.equal(url.hash, "#tabela-comparacao");
  assert.equal(url.searchParams.get("departamento"), "INF");
  assert.deepEqual(url.searchParams.getAll("quadroA"), ["PRINCIPAL", "HORISTA"]);
  assert.equal(url.searchParams.get("pagina-comparacao"), "2");
  assert.equal(url.searchParams.get("pagina-outra"), "3");
  assert.equal(url.searchParams.has("pagina-invalida"), false);
  assert.equal(url.searchParams.has("formato"), false);
});
