import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { strFromU8, unzipSync } from "fflate";

async function port() {
  const server = createServer().listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => server.once("listening", resolve).once("error", reject));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}
const zonePort = await port();
const portalPort = await port();
const zone = `http://127.0.0.1:${zonePort}`;
const portal = `http://127.0.0.1:${portalPort}`;
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", VRAC_ZONE_ORIGIN: zone, VRAC_AUTH_MODE: "demo",
  VRAC_VERSAO: "verificacao-local" };
assert.equal(env.VRAC_DATA_MODE, "synthetic-file", "Configure os arquivos fictícios antes da verificação.");
const processes = [
  spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", zonePort],
    { env, stdio: "inherit", windowsHide: true }),
  spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "scripts/portal", "--hostname", "127.0.0.1", "--port", portalPort],
    { env, stdio: "inherit", windowsHide: true }),
];

async function ready(url) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000) }).catch(() => null);
    if (response?.ok) return response.text();
    await delay(300);
  }
  throw new Error("Servidor local indisponível.");
}
async function successful(path) {
  const response = await fetch(portal + path);
  assert.equal(response.status, 200, path);
  return response;
}
async function verifyCharts(html, analysis, minimum) {
  const links = [...html.matchAll(/href="([^"]*grafico=\d+[^"]*)"/gu)].map((match) => match[1].replaceAll("&amp;", "&"));
  assert.ok(links.length >= minimum, `Gráficos ausentes em ${analysis}`);
  for (const [index, link] of links.entries()) {
    const image = await successful(link);
    assert.match(image.headers.get("content-type"), /image\/png/u);
    assert.equal(image.headers.get("content-disposition"), `attachment; filename="vrac-${analysis}-grafico-${index + 1}-ficticio.png"`);
    assert.equal(Buffer.from(await image.arrayBuffer()).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
}
const chartKinds = (html) => [...html.matchAll(/data-chart-kind="([^"]+)"/gu)].map((match) => match[1]);

function verifyReadingNavigation(html, section) {
  const navigation = html.match(/<nav class="result-nav"[^>]*>(.*?)<\/nav>/u)?.[1];
  assert.ok(navigation, `Atalhos de resultados ausentes em ${section}`);
  const targets = [...navigation.matchAll(/href="#([^"]+)"/gu)].map((match) => match[1]);
  assert.ok(targets.length, `Atalhos sem destino em ${section}`);
  for (const id of targets) assert.ok(html.includes(`id="${id}"`), `Atalho ${id} sem seção em ${section}`);
}

async function verifyConsolidatedScope(department, files) {
  const routes = {
    panorama: "/vrac/docentes", comparacao: "/vrac/docentes/comparacao", historico: "/vrac/docentes/historico",
    "carga-horaria": "/vrac/docentes/carga-horaria", gratificacoes: "/vrac/docentes/gratificacoes",
    alunos: "/vrac/alunos/geral", bolsas: "/vrac/alunos/bolsas",
  };
  await Promise.all(Object.entries(routes).map(async ([id, path]) => {
    const page = await (await successful(`${path}?departamento=${department}`)).text();
    const links = [...page.matchAll(/href="([^"\s]+)"/gu)].map((match) => match[1].replaceAll("&amp;", "&"));
    const pngs = links.filter((link) => link.startsWith(`/vrac/api/relatorios/${id}?`) && link.includes("formato=png"));
    if (id === "comparacao" && page.includes("Escolha os grupos da comparação")) {
      assert.equal(pngs.length, 0);
      assert.ok(Object.keys(files).every((file) => !file.startsWith("comparacao/")));
      assert.match(strFromU8(files["LEIA-ME.txt"]), /Selecione um quadro ou categoria funcional em pelo menos um grupo/u);
      return;
    }
    assert.ok(pngs.length, `Tela sem gráficos: ${id} / ${department || "Todos"}`);
    for (const link of pngs) {
      const params = new URL(link, portal).searchParams;
      const key = id === "bolsas" ? `${id}/${params.get("tabela")}.png` : `${id}/graficos/grafico-${Number(params.get("grafico")) + 1}.png`;
      const image = new Uint8Array(await (await successful(link)).arrayBuffer());
      assert.deepEqual(image, files[key], `Tela e ZIP divergiram: ${key} / ${department || "Todos"}`);
    }
  }));
}
const proof = process.argv[2];
try {
  const [, home] = await Promise.all([ready(zone + "/vrac"), ready(portal + "/")]);
  const health = await fetch(zone + "/saude", { redirect: "manual" });
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("content-type"), "application/json; charset=utf-8");
  assert.equal(health.headers.get("cache-control"), "no-store");
  assert.deepEqual(await health.json(), { ok: true, versao: env.VRAC_VERSAO });
  assert.match(home, /Portal local de verificação/u);
  const dashboard = await (await successful("/vrac")).text();
  assert.match(dashboard, /Ambiente de Análises Acadêmicas/u);
  const consolidatedForm = dashboard.match(/<form[^>]*action="\/vrac\/api\/relatorios\/completo"[^>]*>/u)?.[0];
  assert.ok(consolidatedForm?.includes("data-report-download"));
  assert.match(dashboard, /Relatório \(PDF\)/u);
  const adm = await (await successful("/vrac/docentes/carga-horaria?departamento=ADM&semestre=2026.2")).text();
  assert.match(adm, /<dt>Horas Reais informadas<\/dt><dd>2\.036<\/dd>/u);
  assert.match(adm, /Vínculos no cadastro/u);
  verifyReadingNavigation(adm, "Carga horária");
  assert.match(adm, /href="#turmas-carga"/u);
  assert.deepEqual(chartKinds(adm), ["bar", "centered-bar", "centered-bar"]);
  await verifyCharts(adm, "carga-horaria", 3);
  const firstAllocation = adm.replaceAll("<!-- -->", "")
    .match(/<summary[^>]*>(fixture-link-\d+) · ([1-9]\d*) turma\(s\)<\/summary>/u);
  assert.ok(firstAllocation, "A contagem de turmas precisa aparecer no resumo.");
  assert.doesNotMatch(adm, /<th scope="col">Disciplina<\/th>/u);
  const allocationPath = "/vrac/api/docentes/carga-horaria/turmas";
  const allocationParams = new URLSearchParams({ departamento: "ADM", semestre: "2026.2", vinculoId: firstAllocation[1] });
  const allocationResponse = await successful(`${allocationPath}?${allocationParams}`);
  assert.equal(allocationResponse.headers.get("cache-control"), "private, no-store");
  const { turmas: classes } = await allocationResponse.json();
  assert.equal(classes.length, Number(firstAllocation[2]));
  assert.ok(classes.every((item) => item.vinculoId === firstAllocation[1] && item.semestre === "2026.2"));
  allocationParams.set("departamento", "INF");
  assert.equal((await fetch(`${portal}${allocationPath}?${allocationParams}`)).status, 404);
  allocationParams.set("vinculoId", "identificador-invalido");
  assert.equal((await fetch(`${portal}${allocationPath}?${allocationParams}`)).status, 400);
  const coverage = await (await successful("/vrac/api/relatorios/carga-horaria?departamento=ADM&semestre=2026.2&formato=csv&tabela=cobertura")).text();
  assert.match(coverage, /"Vínculos no cadastro";6/u);
  assert.match(coverage, /"Sem linha na fonte";0/u);
  const invalidWorkload = await (await successful("/vrac/docentes/carga-horaria?departamento=ADM&semestre=2099.2")).text();
  assert.match(invalidWorkload, /Revise os filtros/u);
  assert.match(invalidWorkload, /2099\.2 \(indisponível\)/u);
  assert.match(invalidWorkload, /<option[^>]*selected=""[^>]*>ADM<\/option>/u);
  assert.doesNotMatch(invalidWorkload, /href="\/vrac\/api\/(docentes|relatorios)\/carga-horaria/u);
  const allWorkload = await (await successful("/vrac/docentes/carga-horaria?semestre=2026.2")).text();
  assert.deepEqual(chartKinds(allWorkload), ["grouped-bar", "stacked", "line"]);
  const comparison = await (await successful("/vrac/docentes/comparacao")).text();
  assert.match(comparison, /Escolha os grupos da comparação/u);
  assert.doesNotMatch(comparison, /href="\/vrac\/api\/(docentes|relatorios)\/comparacao/u);
  assert.equal((await fetch(portal + "/vrac/api/docentes/comparacao")).status, 400);
  assert.equal((await fetch(portal + "/vrac/api/relatorios/comparacao?formato=pdf")).status, 400);
  const chosenComparison = "/vrac/docentes/comparacao?departamento=ADM&grupos=1&quadroA=PRINCIPAL";
  for (const [path, analysis, minimum] of [
    ["/vrac/docentes?departamento=ADM", "panorama", 2],
    [chosenComparison, "comparacao", 1],
    ["/vrac/docentes/historico?departamento=ADM", "historico", 2],
    ["/vrac/docentes/gratificacoes?departamento=ADM", "gratificacoes", 3],
  ]) {
    const page = await (await successful(path)).text();
    assert.match(page, /<summary[^>]*>Exportar/u);
    verifyReadingNavigation(page, analysis);
    if (analysis === "comparacao") {
      assert.equal(chartKinds(page)[0], "grouped-bar");
      assert.match(page, /href="\/vrac\/docentes\/carga-horaria\?departamento=ADM"/u);
      assert.doesNotMatch(page, /href="\/vrac\/docentes\/historico\?/u);
    }
    if (analysis === "panorama") assert.match(page, /Registros com vínculo por departamento/u);
    if (analysis === "gratificacoes") assert.deepEqual(chartKinds(page), ["bar", "bar", "line"]);
    await verifyCharts(page, analysis, minimum);
  }
  const firstEvents = await (await successful("/vrac/docentes/gratificacoes?situacao=ATIVO")).text();
  const eventsLink = firstEvents.match(/href="([^"]*pagina-gratificacoes-lancamentos=2#tabela-gratificacoes-lancamentos)"/u)?.[1];
  assert.ok(eventsLink, "A listagem de lançamentos precisa ter uma segunda página.");
  const eventsPage = new URL(eventsLink.replaceAll("&amp;", "&"), portal);
  assert.equal(eventsPage.searchParams.get("situacao"), "ATIVO");
  const secondEvents = await (await successful(eventsPage.pathname + eventsPage.search)).text();
  const detail = secondEvents.match(/(<details[^>]*id="tabela-gratificacoes-lancamentos"[^>]*>)([\s\S]*?)<\/details>/u);
  assert.ok(detail?.[1].includes('open=""'), "O detalhe deve reabrir na página solicitada.");
  const eventRows = detail[2].match(/<tbody>([\s\S]*?)<\/tbody>/u)?.[1];
  assert.ok(eventRows);
  assert.equal((eventRows.match(/<tr>/gu) ?? []).length, 25);
  assert.ok(detail[2].includes("Página 2 de 3"));
  const eventsCsv = detail[2].match(/href="([^"]*tabela=eventos[^"]*)"/u)?.[1];
  assert.ok(eventsCsv);
  assert.ok(!eventsCsv.includes("pagina-"));
  const allEvents = await (await successful(eventsCsv.replaceAll("&amp;", "&"))).text();
  assert.equal(allEvents.trimEnd().split(/\r?\n/u).length - 1, 70);

  const students = await (await successful("/vrac/alunos/geral?inicio=20261&fim=20262")).text();
  verifyReadingNavigation(students, "Análise Geral de Alunos");
  assert.match(students, /Situação acadêmica em 2026\.2/u);
  assert.match(students, /<summary[^>]*>Exportar/u);
  assert.match(students, /<th scope="col">Curso<\/th>/u);
  assert.match(students, /Formados sem cobertura\. A fonte do cadastro e o tratamento do código FO aguardam confirmação/u);
  assert.match(students, /<dt>Formados<\/dt><dd>Sem dados<\/dd>/u);
  assert.match(students, /Formados · sem dados/u);
  assert.match(students, /<th scope="row">2026\.2<\/th><td class="numeric">32<\/td><td class="numeric">11<\/td>/u);
  assert.deepEqual(chartKinds(students), ["line", "line", "bar"]);
  assert.match(students, /Matriculados por curso em 2026\.2/u);
  assert.match(students, /Matriculados \(MT\/MC\)/u);
  assert.match(students, /stroke-dasharray=/u);
  await verifyCharts(students, "alunos", 3);
  const singleCourse = await (await successful("/vrac/alunos/geral?curso=101&inicio=20261&fim=20262")).text();
  assert.deepEqual(chartKinds(singleCourse), ["line", "line"]);
  const studentPdf = await successful("/vrac/api/relatorios/alunos?formato=pdf&inicio=20261&fim=20262");
  assert.match(studentPdf.headers.get("content-type"), /application\/pdf/u);
  const style = students.match(/href="(\/vrac-static\/[^"]+\.css[^"]*)"/u)?.[1];
  assert.ok(style);
  assert.match((await successful(style.replaceAll("&amp;", "&"))).headers.get("content-type"), /text\/css/u);
  assert.match((await successful("/vrac/branding/_puc_rio-H_mono_abr_rgb_23-10-18.png")).headers.get("content-type"), /image\/png/u);
  const scholarship = (await (await successful("/vrac/alunos/bolsas?semestre=20262&competencia=2026-08")).text()).replaceAll("<!-- -->", "");
  verifyReadingNavigation(scholarship, "Bolsas");
  assert.match(scholarship, /action="\/vrac\/alunos\/bolsas#resultados"/u);
  assert.match(scholarship, /Mais filtros/u);
  assert.match(scholarship, /Filtros aplicados/u);
  assert.match(scholarship, /<dl class="analysis-metrics">/u);
  assert.match(scholarship, /<dt>Total de matrículas<\/dt><dd[^>]*>36<\/dd>/u);
  assert.match(scholarship, /<dt>Movimentos de bolsa<\/dt><dd[^>]*>12<\/dd>/u);
  const scholarshipTitles = ["Bolsas por forma de ingresso e curso/programa", "Matrículas com bolsa no recorte", "Bolsas por faixa percentual"];
  const chartHeadings = [...scholarship.matchAll(/<h3 id="title-[^"]+">([^<]+)<\/h3>/gu)].map((match) => match[1]);
  assert.deepEqual(chartHeadings, scholarshipTitles);
  assert.deepEqual(chartKinds(scholarship), ["stacked-column", "stacked", "bar"]);
  assert.equal((scholarship.match(/>Ver tabela do gráfico</gu) ?? []).length, 3);
  assert.equal((scholarship.match(/class="button button-secondary" aria-label="Baixar gráfico \(PNG\)/gu) ?? []).length, 3);
  for (const name of ["academico", "proporcao", "percentual"]) {
    const image = await successful(`/vrac/api/relatorios/bolsas?formato=png&tabela=${name}&semestre=20262&competencia=2026-08`);
    assert.match(image.headers.get("content-type"), /image\/png/u);
    assert.equal(image.headers.get("content-disposition"), `attachment; filename="vrac-bolsas-${name}-ficticio.png"`);
    assert.equal(Buffer.from(await image.arrayBuffer()).subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  }
  const csvPath = "/vrac/api/relatorios/alunos?formato=csv&tabela=semestral&inicio=20261&fim=20262";
  const csv = await successful(csvPath);
  assert.equal(csv.headers.get("cache-control"), "private, no-store");
  const throughPortal = await csv.text();
  assert.match(throughPortal, /"2026\.2";32;11;;0/u);
  assert.equal(throughPortal, await (await fetch(zone + csvPath)).text());
  const png = Buffer.from(await (await successful("/vrac/api/relatorios/alunos?formato=png")).arrayBuffer());
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  const zip = unzipSync(new Uint8Array(await (await successful("/vrac/api/relatorios/completo?formato=zip")).arrayBuffer()));
  for (const asset of ["alunos/semestral.csv", "bolsas/proporcao.csv", "bolsas/academico.png", "bolsas/proporcao.png",
    "bolsas/percentual.png", "carga-horaria/turmas.csv", "carga-horaria/cobertura.csv", "panorama/composicao.csv", "alunos/semestral.png",
    "alunos/graficos/grafico-2.png", "carga-horaria/graficos/grafico-3.png"]) {
    assert.ok(zip[asset]?.length, asset);
  }
  const homeZip = unzipSync(new Uint8Array(await (await successful("/vrac/api/relatorios/completo?departamento=&formato=zip")).arrayBuffer()));
  assert.deepEqual(homeZip, zip);
  await verifyConsolidatedScope("", homeZip);
  const admZip = unzipSync(new Uint8Array(await (await successful("/vrac/api/relatorios/completo?departamento=ADM&formato=zip")).arrayBuffer()));
  await verifyConsolidatedScope("ADM", admZip);
  const context = strFromU8(admZip["LEIA-ME.txt"]);
  assert.match(context, /Histórico de Docentes[\s\S]*?Departamento: ADM[^\r\n]*Semestre inicial: 2026\.1[^\r\n]*Semestre final: 2026\.2/u);
  if (!env.VRAC_SYNTHETIC_PAYMENTS_FILE) {
    const payments = await (await successful("/vrac/alunos/pagantes")).text();
    assert.match(payments, /aguarda um extrato agregado fictício/u);
    assert.match(strFromU8(zip["LEIA-ME.txt"]), /Aguardando a fonte agregada fictícia/u);
  } else {
    const payments = await (await successful("/vrac/alunos/pagantes")).text();
    verifyReadingNavigation(payments, "Pagantes × Bolsistas");
    assert.match(payments, /Pagantes integrais/u);
    assert.deepEqual(chartKinds(payments), ["stacked-column", "stacked-column"]);
    assert.match(payments, /Total de matriculados/u);
    assert.match(payments, /Total de ingressantes/u);
    await verifyCharts(payments, "pagantes", 2);
    const data = await successful("/vrac/api/relatorios/pagantes?formato=csv&tabela=matriculados");
    assert.match(await data.text(), /"Total de referência";"Bolsistas integrais";"Bolsistas parciais";"Pagantes integrais"/u);
    const totalPayments = await fetch(`${portal}/vrac/api/relatorios/pagantes?formato=csv&tabela=matriculados&recorte=TODOS`);
    if (totalPayments.ok) {
      assert.equal(strFromU8(homeZip["pagantes/matriculados.csv"]), await totalPayments.text());
    } else {
      assert.equal(totalPayments.status, 400);
      assert.equal(homeZip["pagantes/matriculados.csv"], undefined);
      assert.match(strFromU8(homeZip["LEIA-ME.txt"]), /O extrato fictício de Pagantes não tem o agregado solicitado/u);
    }
  }
  const consolidatedPaths = [
    "/vrac/api/relatorios/completo?formato=pdf",
    "/vrac/api/relatorios/completo?formato=pdf&departamento=ADM",
  ];
  const [pdf] = await Promise.all(consolidatedPaths.map(async (path) => {
    const response = await successful(path);
    assert.equal(response.headers.get("content-type"), "application/pdf");
    assert.equal(response.headers.get("content-disposition"), 'attachment; filename="vrac-completo-ficticio.pdf"');
    assert.match(response.headers.get("cache-control") ?? "", /no-store/u);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    assert.ok(bytes.subarray(-200).includes(Buffer.from("%%EOF")));
    assert.ok(bytes.length > 30_000);
    return bytes;
  }));
  if (proof) writeFileSync(proof, pdf, { flag: "wx" });
  assert.equal((await fetch(portal + "/vrac/api/relatorios/alunos?inicio=20262&fim=20261")).status, 400);
  assert.equal((await fetch(portal + "/vrac/api/relatorios/alunos?formato=png&grafico=999")).status, 400);
  assert.equal((await fetch(portal + "/vrac/api/relatorios/completo?departamento=ZZZ")).status, 400);
  console.log("Verificação local concluída: páginas, filtros, CSS, marca, CSV, PNG, ZIP e PDF via Multi-Zones.");
} finally {
  for (const process of processes) process.kill();
}
