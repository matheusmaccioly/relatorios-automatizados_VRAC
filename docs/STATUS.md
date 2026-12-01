## Organização das branches — 01/12/2026

- A versão Streamlit foi preservada no commit `038c28d` da branch
  `codex/streamlit-legado`. A `main` passa a usar o Next.js em `web/`.
- A entrada e os arquivos de execução do Streamlit ficam na branch legada.
  Os materiais de marca, o histórico e as referências de análises seguem
  disponíveis no repositório.
- Passaram os 51 testes, a checagem de tipos, o build de produção e a
  verificação local com amostras fictícias pelo portal Multi-Zones.


## Validação do container Linux com dados fictícios — 01/12/2026

- Imagem construída e executada numa VM Linux local `amd64`, com Docker
  Engine 29.5.2 e Docker Compose v2.40.3. O serviço foi publicado em
  `127.0.0.1:18080` com `web/compose.synthetic.yaml`, em modo de demonstração.
- O Docker indicou `healthy`. A rota `GET /saude` respondeu HTTP 200
  com `{"ok":true}` e `Cache-Control: no-store`. O processo executou
  com UID 1000, com o sistema de arquivos do container e as amostras
  montados em modo somente leitura.
- Os testes HTTP conferiram a página inicial, as oito análises, o CSS
  e a marca. Verificaram também as turmas sob demanda no recorte ADM
  de 2026.2 e a segunda página de lançamentos ativos de gratificação.
- Passaram os downloads de CSV e PNG, o PDF consolidado de 33 páginas,
  o ZIP consolidado e o ZIP de Carga Horária. Foram verificadas as
  seções do PDF, a integridade dos ZIPs, as tabelas e a prévia da Carga
  Horária. O CSV de lançamentos ativos trouxe os 70 registros do recorte.
- A validação cobriu o modo fictício. SSO institucional, views da LIUXIAO
  e execução no ambiente de produção ficam para a homologação com a DSI.
  [Comandos e montagem das amostras](../web/README.md#executar-a-demonstração-em-container)

## Checagem de saúde no Next.js — 01/12/2026

- `GET /saude` segue o contrato do Painel de Indicadores. Responde
  HTTP 200 com JSON `{"ok":true}` e inclui `versao` quando
  `VRAC_VERSAO` é informada. A rota responde sem autenticação e com
  `Cache-Control: no-store`. O Dockerfile usa a rota pela porta `PORT`.
- Passaram 51 testes, checagem de tipos, build de produção e
  verificação Multi-Zones com os arquivos fictícios. A rota e o
  comando do healthcheck foram conferidos em processos locais, com e
  sem versão e com SSO sem configuração. A execução dentro de um
  container Linux fica para um host com Docker Engine.

## SSO e permissões por departamento no Next.js — 01/12/2026

- Implementados login e logout OIDC pelo Portal Administrativo com
  PKCE S256, verificação de assinatura do ID token e confirmação do
  usuário no UserInfo. A sessão usa cookies cifrados e a aplicação
  consulta as permissões do usuário a cada requisição.
- Páginas e APIs exigem sessão e autorização. Os filtros, cálculos,
  caches e arquivos exportados usam somente o escopo autorizado.
  O modo de demonstração é explícito e aceita os modos de dados fictícios.
- Passaram 51 testes, a checagem de tipos, a build e a verificação
  local via Multi-Zones. Com provedor OIDC simulado por HTTPS,
  passaram login e logout, rejeição de estado e assinatura inválidos,
  validação de usuário no UserInfo e isolamento de ADM e INF, inclusive
  no ZIP consolidado e em acessos alternados ao mesmo cache.
- A homologação com a DSI depende do cadastro do cliente VRAC,
  das URLs de callback e logout e das atribuições reais por departamento.
  Os testes usaram bases fictícias. O contrato de `/saude` segue pendente.
  [Configuração e permissões](../web/README.md#sso-e-permissões-por-departamento)

## Container Next.js para a demonstração fictícia — 01/12/2026

- A imagem Linux gera o Next.js e o worker de PDF durante o build.
  A execução usa o usuário `node`, porta configurável via `PORT`
  e logs na saída padrão. O Compose só publica no loopback e monta
  as amostras e o sistema de arquivos da aplicação em modo de leitura.
- Os 50 testes e a checagem de tipos passaram. Em uma pasta limpa,
  passaram `npm ci`, `npm run build` e `npm prune --omit=dev`.
  A execução local só com os artefatos da imagem e as dependências de produção
  confirmou telas, porta por ambiente, CSS, marca, PDF e ZIP, com e
  sem o TSV fictício de Pagantes. O Compose validou a configuração
  efetiva da porta, da montagem somente leitura e do caminho do Dockerfile.
- A máquina de teste carece de Docker e WSL. A construção e execução
  da imagem Linux pelo Docker precisam ser conferidas em um host com
  o engine disponível. SSO e contrato de `/saude` ficam para a etapa
  indicada por Matheus.
  [Comandos e montagem das amostras](../web/README.md#executar-a-demonstração-em-container)

## Preparação de publicação interna no Next.js — 01/12/2026

- Caio informou que Gustavo aprovou o acesso aos dados. O endereço
  restrito à rede PUC-Rio foi solicitado ao RDC. A DSI cuida do
  container, dos pipelines, das configurações e das views na LIUXIAO.
- O Next.js já tem uma prova local de Multi-Zones e depende do SQL
  Server fictício ou de arquivos sintéticos. O Supabase pertence à
  implementação anterior em Python. Para a entrega interna, faltam
  SSO institucional, autorização server-side por departamento,
  fontes aprovadas na LIUXIAO e contrato de execução em container.
- O contrato de SSO, saúde e variáveis de ambiente deve ser conferido
  no `painel-indicadores`. Nesta etapa houve conferência estática do
  código e registro da divisão do trabalho.
  [Preparação da entrega](operations/DSI_REQUESTS.md#preparação-da-entrega-à-dsi--01122026)

## P95 do PDF consolidado com exportações simultâneas — 01/12/2026

- O PDF reaproveita a medição das linhas do anexo de turmas.
  A montagem copia os fragmentos para um buffer crescente e
  permite liberar temporários entre grupos de páginas. A partir
  de 2 MiB, o worker é encerrado após devolver o PDF.
- Em ADM, com os três fluxos simultâneos, o P95 do PDF caiu de
  980,6 para 921,1 ms. O P95 da página passou de 329,1 para
  451,9 ms e o do ZIP, de 702,8 para 719,5 ms. O pico residente
  passou de 525,1 para 533,4 MiB. A navegação e o ZIP ficaram
  abaixo dos P95 anteriores ao worker.
- Com o PDF geral, o P95 simultâneo caiu de 8,91 para 7,31 s e
  o pico residente foi de 540,8 para 510,3 MiB. O pico privado
  subiu de 585,7 para 614,0 MiB e o P95 da página, de 368,7 para
  410,0 ms, na amostra de oito pedidos por fluxo.
- Zero erros e zero tempos limite nos 348 pedidos de cada versão
  do ensaio principal. Os PDFs de 55, 1.459 e 58 páginas passaram
  na comparação byte a byte após normalizar os metadados.
  [Medições e conferência](guides/DESEMPENHO_EXPORTACOES_NEXT.md#p95-do-pdf-consolidado-com-exportações-simultâneas--01122026)

## Pico de memória do worker de PDF — 01/12/2026

- O worker do PDF consolidado usa até 32 MiB na área de objetos
  recém-criados do V8. Na sonda de ADM, o heap alocado no worker
  chegou a 90,8 MiB, ante 185,1 MiB no worker anterior.
- Em ADM, o pico residente com os três fluxos simultâneos caiu de
  643,7 para 525,1 MiB. O P95 da página subiu de 298,3 para
  329,1 ms e o do ZIP, de 683,6 para 702,8 ms. Ambos ficaram
  abaixo da referência anterior ao uso do worker.
- Com o PDF geral, o pico residente simultâneo caiu de 611,3
  para 540,8 MiB. O P95 da paginação caiu de 536,5 para 368,7 ms
  e o do ZIP, de 1.011,9 para 697,3 ms. Zero erros e zero tempos
  limite nos 348 pedidos em cada versão.
  [Medições por condição](guides/DESEMPENHO_EXPORTACOES_NEXT.md#pico-de-memória-do-worker-de-pdf--01122026)

## PDF consolidado em worker — 01/12/2026

- O Next.js usa um worker por processo para renderizar o PDF
  consolidado, com uma renderização por vez.
- Com os três pedidos simultâneos e o PDF geral de 1.459 páginas,
  o P95 da página 2 foi de 8,65 s para 537 ms e o do ZIP de
  8,73 s para 1,01 s. O pico de memória residente passou de
  550,0 para 611,3 MiB.
- No recorte ADM, com o PDF de 55 páginas, o P95 simultâneo da
  paginação caiu de 773,6 para 298,3 ms e o do ZIP caiu de 850,4
  para 683,6 ms. O P95 do PDF passou de 643,5 para 886,2 ms e o
  pico de memória residente passou de 504,9 para 643,7 MiB.
- Foram zero erros em 348 pedidos por versão. Os PDFs completos
  tiveram o mesmo conteúdo após normalizar os metadados de geração.
  [Medição, memória e conferência](guides/DESEMPENHO_EXPORTACOES_NEXT.md#pdf-consolidado-em-worker--01122026)

## Concorrência na paginação e nas exportações — 01/12/2026

- No recorte fictício ADM, ATIVO, 2026.2, com o PDF de 55 páginas
  em paralelo, o P95 da página 2 subiu de 46,5 para 773,6 ms, o
  do ZIP de 475,6 para 850,4 ms e o do PDF de 397,5 para 643,5 ms.
  O pico de memória residente subiu de 479,2 para 504,9 MiB.
- Com o PDF geral de 1.459 páginas, o P95 da paginação passou de
  87,7 ms a 8,65 s e o do ZIP passou de 545,1 ms a 8,73 s. O
  pico de memória residente subiu de 479,9 para 550,0 MiB.
- Os 348 pedidos passaram nas conferências de integridade, com
  zero erros nos ensaios isolados e concorrentes. A carga local foi
  de até três pedidos simultâneos.
  [Método e resultados](guides/DESEMPENHO_EXPORTACOES_NEXT.md#paginação-e-exportações-simultâneas--01122026)

## Primeira geração da prévia no ZIP de Carga Horária — 01/12/2026

- A prévia grande de Carga Horária usa duas faixas renderizadas em
  paralelo e codificação PNG com zlib nativo. Valores negativos
  usam a imagem inteira para preservar o eixo das barras.
- No recorte fictício ADM, ATIVO, 2026.2, a mediana do primeiro
  download caiu de 683,2 para 604,7 ms em 10 pares. Com o servidor
  aquecido e PNGs frios, caiu de 501,1 para 420,6 ms em 16 pares.
  O ZIP passou de 330.784 para 284.467 bytes.
- As oito entradas foram preservadas. A prévia manteve os pixels
  RGBA e os outros sete arquivos conservaram seus hashes. Passaram
  os 50 testes, a checagem de tipos, a build e a verificação local.
  [Medição e conferência](guides/DESEMPENHO_EXPORTACOES_NEXT.md#primeiro-download-do-zip-de-carga-horária--01122026)

## Pico no ZIP de Carga Horária — 01/12/2026

- No recorte fictício ADM, ATIVO, 2026.2, o pico se repetiu em um de
  32 downloads e chegou a 874 ms. A instrumentação apontou a
  renderização e a codificação da prévia `docentes.png` como o
  principal custo.
- O ZIP de Carga Horária reaproveita PNGs pelo SVG e pela versão
  das fontes, com limite por processo de 64 imagens e 8 MiB. No
  comparativo de 32 pares consecutivos, a mediana caiu de 505 para
  51 ms e o P95 de 684 para 82 ms. Com as imagens frias e o processo
  aquecido, a mediana foi de 507 ms.
- Os oito arquivos do ZIP mantiveram os hashes da referência.
  Alterações na fonte se refletiram no CSV e nos gráficos afetados.
  Os 48 testes, a checagem de tipos, a build e a verificação local
  com e sem o extrato de Pagantes passaram.
  [Medições e recorte](guides/DESEMPENHO_EXPORTACOES_NEXT.md#investigação-do-pico-no-zip-de-carga-horária--01122026)

## Otimização dos PDFs e ZIPs no Next.js — 30/11/2026

- A build do Next.js prepara a cor e a transparência do PNG oficial
  usado na capa do PDF, em resolução original. O ZIP usa renderização
  assíncrona em lotes de até três imagens e reaproveita PNGs de SVGs
  idênticos dentro do pacote.
- Nos mesmos oito recortes e duas amostras fictícias, o PDF caiu
  de 979–1.126 ms para 88–196 ms em mediana. No ZIP, a redução por
  recorte ficou entre 14% e 52%. Todos os arquivos internos dos ZIPs
  foram conferidos byte a byte, também no relatório consolidado. A
  conferência dos PDFs combinou paridade visual e comparação do conteúdo
  das 1.459 páginas do consolidado ampliado.
- Passaram os 46 testes do Next.js, `npm.cmd run check`, `npm.cmd run build`
  e `npm.cmd run verify:local` com e sem o TSV de Pagantes.
  [Tempos e conferência dos relatórios](guides/DESEMPENHO_EXPORTACOES_NEXT.md)

## Medição do desempenho do cache no Next.js — 30/11/2026

- Comparei as oito análises em uma build local de produção com cache
  ligado e desligado, com os mesmos filtros e arquivos fictícios nos
  dois modos. A referência sem cache foi reconstruída para isolar a
  medição. Os dois cenários produziram 2.144 respostas válidas, com
  hashes iguais dos CSVs avulsos e dos CSVs nos ZIPs e o mesmo número
  de páginas dos PDFs.
- Com os JSONs ampliados, a página 2 ficou de 65% a 73% mais rápida
  nos cinco recortes paginados por JSON. Os CSVs ficaram de 86% a
  91% mais rápidos nas sete análises por JSON. Na primeira consulta,
  a maior alta na mediana foi de 8,6 ms. PDF continuou perto de 1 s.
  As tabelas por análise incluem a amostra original e as exportações
  em CSV, ZIP e PDF. [Medição completa](guides/DESEMPENHO_CACHE_NEXT.md)

## Cache de Panorama, Comparação de Docentes, Bolsas e Pagantes × Bolsistas — 30/11/2026

- As quatro análises passam a guardar até 16 recortes cada em memória
  por processo do Next.js. A tela, as exportações e os controles de
  paginação usam o mesmo cálculo para os filtros efetivos. Os downloads
  mantêm as tabelas completas do recorte.
- A versão do cadastro fictício é conferida para Panorama e Comparação.
  O JSON de Alunos é a fonte de Bolsas e da Análise Geral. Pagantes ×
  Bolsistas usa o próprio TSV. A próxima consulta a uma análise afetada
  recalcula em caso de alteração. Uma fonte ausente ou inválida gera
  indisponibilidade até ser restaurada.
- No modo SQL Server fictício, Panorama e Comparação mantêm a leitura
  da view a cada pedido e usam uma assinatura do conteúdo da projeção
  para invalidar o cálculo quando os dados mudam. A ordem das linhas
  na consulta não afeta a assinatura.

Em teste HTTP da build local, uma única leitura do arquivo e um único
cálculo atenderam aos pedidos simultâneos de tela e exportação por
recorte. Os CSVs coincidiram com os da build anterior e os ZIPs mantiveram
as tabelas completas. Foram conferidos 60 registros de composição,
30 departamentos da comparação, 30 linhas por curso em Bolsas e
30 semestres em cada tabela de Pagantes × Bolsistas. A troca, a
indisponibilidade e a recuperação das fontes foram verificadas. No modo
SQL Server fictício, um driver simulado confirmou o reaproveitamento
entre página e CSV e a atualização independente de cada projeção.

Passaram os 46 testes do Next.js, `npm.cmd run check`, `npm.cmd run build`
e `npm.cmd run verify:local` com e sem o extrato fictício de Pagantes.

[Cache no servidor](../web/lib/file-scope-cache.ts) ·
[Análises docentes](../web/lib/faculty-server.ts) ·
[Análises de alunos](../web/lib/student-server.ts)

## Cache do Histórico de Docentes e de Gratificações — 30/11/2026

- As telas e as exportações reutilizam os resultados completos dos
  filtros aplicados. Em Gratificações, a troca de página usa o mesmo
  cálculo. O CSV do Histórico contém todos os semestres e competências
  do intervalo. Os CSVs de Gratificações incluem todos os lançamentos
  ou vínculos do recorte, e o ZIP inclui as tabelas completas do resumo.
- As análises usam o cache em memória do Next.js, com até 16 recortes
  por análise e por processo no modo fictício por arquivo. O servidor
  confere a versão da origem a cada consulta e recalcula quando o
  arquivo muda. A falta da origem ou um arquivo inválido produz um
  aviso de indisponibilidade.

As leituras das duas fontes são centralizadas no servidor. As opções
dos filtros são preparadas por versão do arquivo.
[Servidor](../web/lib/faculty-server.ts) ·
[Histórico](../web/lib/faculty-history.ts) ·
[Gratificações](../web/lib/faculty-functions.ts) ·
[Cache](../web/lib/file-scope-cache.ts)

Passaram os 41 testes do Next.js, `npm.cmd run check`, `npm.cmd run build`
e `npm.cmd run verify:local` com e sem o extrato fictício de Pagantes.
Uma build local instrumentada confirmou uma leitura do conteúdo e
um cálculo por recorte entre as páginas e os downloads. O CSV do
Histórico manteve 8 semestres e 48 competências, também presentes no
ZIP. Em Gratificações, a página mostrou até 25 linhas e os CSVs
trouxeram os 60 lançamentos e os 60 vínculos da amostra. Também foram
conferidos os quatro resumos do ZIP, a atualização independente de
cada origem e a recuperação após indisponibilidade.

## Cache de resultados por recorte — 30/11/2026

- A Análise Geral de Alunos e a Carga Horária reutilizam o cálculo do
  recorte na tela, na troca de página e nas exportações. Os filtros
  efetivamente aplicados definem o recorte. Página, tabela e formato
  ficam fora da chave. A Carga Horária mantém o detalhe de turmas sob
  demanda e reutiliza o resumo ao montar o anexo completo.
- O Next.js mantém até 16 recortes recentes por análise em cada processo,
  no modo fictício por arquivo. A cada consulta, verifica a identidade e
  a versão do arquivo. Alterações invalidam os resultados. Se a fonte
  fica indisponível ou inválida, a consulta informa a falha e pode ser
  repetida quando a fonte voltar.

Passaram os 37 testes do Next.js, `npm.cmd run check`, `npm.cmd run build`
e `npm.cmd run verify:local` com e sem o extrato de Pagantes. Em uma cópia
local instrumentada da build, houve uma só leitura do conteúdo da fonte e
um só cálculo por recorte entre páginas, CSV, ZIP e consulta de turmas,
inclusive com requisições simultâneas. Os recortes fictícios mantiveram as 90 linhas
de Alunos e as 60 de Carga Horária nas exportações. Troca, indisponibilidade
e recuperação dos arquivos foram verificadas no mesmo processo.

## Paginação das tabelas de detalhe — 30/11/2026

- O servidor renderiza até 25 linhas por tabela nas análises Geral e
  Pagantes × Bolsistas, no Panorama e na Comparação de Docentes, na Carga
  Horária e em Gratificações. Cada tabela tem sua própria página. Os
  links preservam os filtros e levam de volta à tabela, que abre quando
  necessário. Ao aplicar filtros novamente, a paginação volta ao início.
- Os indicadores, os gráficos e as exportações usam todos os dados do
  recorte. Na demonstração, o servidor continua lendo os arquivos
  fictícios para calcular os resultados completos.
- Nos recortes fictícios medidos, o HTML inicial sem compressão diminuiu
  29% em Carga Horária e Gratificações e 18% na Análise Geral. Com gzip,
  as reduções foram de 13%, 12% e 5%, respectivamente.

Passaram os 32 testes do Next.js, `npm.cmd run check`, `npm.cmd run build`
e `npm.cmd run verify:local` com e sem o extrato de Pagantes. No navegador,
a navegação manteve o departamento e o período, reabriu a tabela de cursos
e voltou à primeira página ao trocar o curso. As exportações em CSV e
ZIP incluíram as 60 linhas de Carga Horária e as 90 linhas de séries por
curso dos recortes de teste.

## Validação do extrato de Pagantes × Bolsistas — 30/11/2026

- O Streamlit recebe o total de referência e as contagens dos grupos
  como medidas próprias. Com base positiva, 12 sobre 10 resulta em
  120%. Base zero ou ausente deixa o percentual sem valor. O Next.js
  preserva essas contagens e explica os percentuais acima de 100% na
  tela e nos relatórios. [Cálculo no Streamlit](../src/vrac/analyses/student_payments.py#L199)
- A validação do extrato por curso compara cada medida nos semestres
  presentes no agregado ou no detalhe. Se o agregado omitir um semestre
  com valores no detalhe, a conciliação falha. Se os oito campos do
  detalhe estiverem vazios, a ausência é compatível. Zero é um valor
  informado. [Conciliação no Next.js](../web/lib/student-payments.ts#L35)

Quatro testes offline selecionados do Streamlit e 29 testes do Next.js
passaram. `npm.cmd run check`, `npm.cmd run build` e
`npm.cmd run verify:local` passaram. Os mesmos TSVs fictícios confirmaram
120% para matriculados, 125% para ingressantes, percentuais vazios com
base indisponível e rejeição do extrato divergente. O navegador mostrou
o percentual e a explicação. CSV, ZIP e PDF foram verificados localmente
com dados fictícios.

## Formados na Análise Geral — 30/11/2026

- A regra de referência do Streamlit (R06, B-M-036) usa o cadastro
  acadêmico filtrado. Para matrículas distintas com situação `FR` ou
  `TD`, considera o menor período cadastral elegível por matrícula.
  O detalhe aplica o código do curso antes de obter esse mínimo.
  [Cálculo da R06](../src/vrac/analyses/academic.py#L1334)
- O Next.js apresenta **Sem dados** nas séries geral e por curso. A
  projeção atual do cadastro contém identificador e ingresso. Para
  habilitar Formados, a fonte cadastral precisa fornecer situação,
  período de referência da formação e dimensões do recorte. O
  responsável pela fonte precisa confirmar o tratamento de `FO`.
- O aviso aparece junto ao resumo. Os gráficos exibem a série sem pontos
  e os CSVs mantêm a coluna com campos vazios.

Passaram dois testes offline da regra de referência no Streamlit,
os 27 testes do Next.js, `npm.cmd run check`, `npm.cmd run build` e
`npm.cmd run verify:local` com e sem extrato fictício de Pagantes. Foi
conferido no navegador e nas exportações o caso sintético com `FR` e
`TD` no histórico do recorte e `FO` fora do filtro. A confirmação da
fonte cadastral e de `FO` segue pendente.

## Lacunas semestrais em Alunos e contagem de movimentos de bolsa — 30/11/2026

- A Análise Geral inclui os semestres internos entre os extremos do
  histórico nos filtros, nas séries geral e por curso e nas exportações.
  Matriculados sem registro aparece como **Sem dados**. A variação é
  calculada entre pontos consecutivos com totais informados. O percentual
  exige base positiva. A exceção de ingresso por dupla diplomação
  permanece aplicável quando há registro de ingresso correspondente.
- O extrator fictício atribui um ID por matrícula antes das junções.
  A regressão confirmou quatro movimentos extraídos para quatro linhas
  de origem. A consulta anterior extraía seis no mesmo cenário.
  Registros legítimos idênticos e linhas sem correspondência foram
  conferidos no teste.

`npm.cmd test` passou com 27 testes, incluindo o CLI de extração.
`npm.cmd run check`, `npm.cmd run build` e `npm.cmd run verify:local`
passaram, com e sem o extrato fictício de Pagantes. Uma segunda amostra
foi extraída de um SQL sintético temporário, com cadastro repetido e
lacuna em 2026.2. Foram conferidos no navegador o semestre isolado e
os três movimentos de duas matrículas em Bolsas. CSV, PNG, PDF e ZIP
foram verificados para a amostra com a lacuna. A validação foi local com
dados fictícios.

## Leitura dos resultados em desktop — 30/11/2026

- As oito análises apresentam o recorte e a exportação junto ao título
  do resultado. A síntese com unidade e os avisos de cobertura vêm antes
  dos gráficos e dos detalhes. Os atalhos levam às seções disponíveis
  na análise, incluindo as competências do Histórico e as turmas de
  Carga Horária.
- Alunos apresenta os indicadores do semestre em destaque e distingue
  zero de falta de dados. Bolsas explicita a base, as matrículas com
  bolsa, a proporção e os movimentos. Pagantes identifica o total de
  referência do extrato.
- Em Docentes, o Panorama identifica registros do cadastro e vínculos
  distintos. A Comparação resume os dois grupos, a interseção e a
  participação. Histórico mostra pessoas e meses com folha. Carga Horária
  e Gratificações indicam as respectivas unidades e fontes.
- Tabelas extensas e critérios usam seções recolhíveis. As linhas dos
  gráficos usam traços distintos na legenda e no desenho. A tela, os
  PNGs e o PDF compartilham os rótulos e o desenho dos gráficos. Os
  indicadores e recortes continuam usando os mesmos cálculos.

`npm.cmd test` passou com 24 testes. `npm.cmd run check`,
`npm.cmd run build` e `npm.cmd run verify:local` passaram. A verificação
Multi-Zones cobriu as oito análises com as amostras fictícias e conferiu
atalhos, tabelas e exportações, com e sem extrato de Pagantes. No navegador
desktop foram conferidos o resumo de Alunos, as unidades de Bolsas e do
Panorama, a abertura de tabelas e o atalho de turmas com carga sob demanda.
O aceite de leitura de Talita e a homologação institucional seguem pendentes.

## Desempenho de Alunos e turmas sob demanda — 30/11/2026

- A Análise Geral de Alunos agrupa o histórico por curso e agrega os
  semestres em uma passagem por população. A comparação antes e depois
  encontrou os mesmos filtros e resultados em 48 recortes sintéticos,
  nas duas amostras de volume e em sete recortes da demonstração, incluindo
  Bolsas, que usa a mesma regra de elegibilidade.
- Em Node.js, a mediana de cinco medições aquecidas em memória passou de
  121,2 para 68,2 ms com 20 mil registros, 35 cursos e oito semestres.
  Com 160 mil registros, 75 cursos e 16 semestres, passou de 2.252,2
  para 592,0 ms. As medições cobrem o cálculo com dados sintéticos.
- Em Carga Horária, a tela inicial usa contagens por vínculo. A abertura
  carrega apenas as turmas do vínculo no recorte aplicado. Reabrir o mesmo
  detalhe reutiliza a resposta na página. O resumo, o detalhe e os
  arquivos usam a mesma regra de seleção. A demonstração ainda lê e
  valida o arquivo JSON completo no servidor.
- Com o lote fictício e o build de produção, o HTML inicial de todos os
  departamentos em 2026.2 caiu de 168.212 para 126.229 bytes (25%).
  Após gzip, a redução foi de 11%. Em ADM, o HTML caiu de 73.509 para
  61.286 bytes (17%). Foram iguais os 12 hashes comparados dos CSVs,
  de um PNG e dos arquivos dentro do ZIP dos recortes de teste.

`npm.cmd test` passou com 24 testes. `npm.cmd run check`,
`npm.cmd run build` e `npm.cmd run verify:local` passaram. A verificação
Multi-Zones rodou com e sem o extrato fictício de Pagantes. No navegador,
foram verificadas a abertura via teclado, a reabertura com reuso e a
nova tentativa após falha simulada. A validação em fonte institucional
e o volume esperado no piloto seguem pendentes.

## Comparação docente, cobertura de carga e fluxo desktop — 30/11/2026

- A comparação exige uma escolha quando o quadro padrão está indisponível.
  A participação mantém a direção do total e é exibida apenas em linhas
  com inclusão e base positiva. No lote fictício, o consolidado registra a
  análise pendente até que haja um grupo padrão aplicável. Os recortes
  escolhidos podem ser exportados na própria análise.
- Carga Horária conta vínculos elegíveis da lotação no cadastro atual.
  O resumo distingue vínculos sem linha de carga, horas nulas e cobertura
  parcial. Zero informado conta como valor. O detalhe e as exportações
  preservam turmas do Planejamento mesmo na ausência de linha de carga.
  A cobertura aparece no PDF e no CSV individual e do ZIP.
- O fluxo em desktop mantém centro e departamento entre análises
  compatíveis. O Histórico usa o departamento da folha, e Pagantes usa
  o recorte do extrato. Em caso de filtro inválido, o formulário conserva
  as escolhas e orienta a correção. O painel de filtros aplicados fica
  aberto inicialmente e os grupos da comparação têm caixas de seleção.
- O menu **Exportar** reúne os arquivos disponíveis para o recorte.
  Downloads apresentam preparação, falha e nova tentativa na própria
  página. O Início usa os filtros iniciais para o departamento escolhido e
  informa que o consolidado identifica análises indisponíveis.

`npm.cmd test` passou com 22 testes. `npm.cmd run check` e
`npm.cmd run build` passaram em uma cópia isolada. A verificação
`npm.cmd run verify:local` passou via Multi-Zones com e sem extrato
fictício de Pagantes. Em navegador desktop foram conferidas a comparação,
a troca preservando ADM, a correção de um semestre inválido, o CSV de
cobertura, o PDF consolidado e a nova tentativa após falha simulada.
SQL Server e aceite de Talita seguem pendentes. A lotação na competência
e a unidade institucional de Horas Reais dependem de validação com a fonte.

## Avaliação do Ambiente de Análises Acadêmicas em Next.js — 30/11/2026

O checkout `codex/vrac-next-docentes`, no commit `22d7d53`, foi avaliado
com as cinco amostras fictícias da demonstração e um TSV sintético separado
para Pagantes × Bolsistas. Filtros aplicados na URL, exportações por recorte,
tabelas dos gráficos e separação de Horas Reais e Planejamento são boas
bases para a demonstração. A priorização considera o uso corporativo em desktop e notebook.

### Correção e interpretação dos indicadores

- **Comparação de Docentes.** A tela abriu com 22 vínculos em cada grupo
  e participação de 100%, pois o quadro do recorte padrão estava ausente
  e ambos os grupos usaram Todos. Um caso sintético com vínculos em
  departamentos diferentes também produziu 200% para INF, porque a inclusão
  validada no total é reaproveitada nas linhas. Exigir a escolha dos grupos
  quando o recorte padrão estiver indisponível e validar a participação por
  departamento. [Cálculo](../web/lib/faculty-comparison.ts#L39)
- **Carga horária.** Em um caso com dois vínculos ativos e uma linha de
  Horas Reais, o resumo exibiu um vínculo e zero sem horas informadas.
  Distinguir cobertura por vínculo, linha ausente e horas nulas, inclusive
  no anexo. A lotação vem do cadastro atual. Para recortes históricos,
  explicitar a coorte ou obter a lotação na competência.
  [Cálculo](../web/lib/faculty-workload.ts#L79)
- **Análise Geral de Alunos.** A regra de Formados do Streamlit usa o
  cadastro, enquanto o Next pode ativar o cálculo pelo histórico ao receber
  FR ou TD. Manter a série indisponível até obter a fonte compatível e
  esclarecer FO. Representar semestres ausentes no eixo para evitar
  variações entre períodos separados por lacunas.
  [Cálculo](../web/lib/student-analyses.ts#L92)
- **Bolsas.** O extrator pode duplicar movimentos ao unir um cadastro com
  matrícula repetida. Deduplicar o mapa de identificadores e conciliar
  os movimentos com a fonte. Na tela, usar “Movimentos de bolsa” para
  eventos e “Matrículas com movimento” para a população deduplicada.
  [Extração](../web/scripts/extract-student-sample.mjs#L14)
- **Panorama, Histórico, Gratificações e Pagantes.** Identificar a unidade
  no título de cada métrica. O Panorama mistura linhas do cadastro e
  vínculos, o Histórico usa pessoas distintas e o calendário da folha,
  e Gratificações combina lançamentos e vínculos. Para Pagantes, confirmar
  com o responsável pela fonte se cada grupo é subconjunto do total de
  referência e validar segundo o contrato do extrato.

### Uso e interface

- Na troca da Comparação em INF para Carga, o departamento voltou para
  Todos. Manter os filtros equivalentes ao trocar de análise. Em erros de
  entrada, manter as escolhas e orientar a correção no campo. Na Comparação,
  usar seleção múltipla com os itens escolhidos visíveis.
- Em desktop, usar duas colunas para filtros e resultados. Dar destaque ao
  recorte aplicado, aos indicadores principais e ao gráfico que responde à
  pergunta da análise. Oferecer acesso direto ao detalhe das tabelas e turmas
  sem alongar a leitura inicial.
- Mostrar a unidade e a cobertura junto aos indicadores.
  Unificar o acesso a PDF, ZIP e CSV e informar preparação e falhas na própria
  página. Corrigir o cabeçalho “Semestre” para “Curso” na tabela de
  Matriculados por curso. Usar formas ou traços para distinguir séries.
  Preservar a identidade visual institucional e as tabelas dos gráficos.

### Desempenho e verificação

- A mediana de três requisições locais aquecidas foi de 36 ms para Carga
  Horária (165 kB de HTML), 1,14 s para PDF consolidado (33 páginas) e
  0,95 s para ZIP consolidado. Em cálculo isolado com dados inventados,
  Análise Geral levou 221 ms com 20 mil linhas e 1,85 s com 160 mil.
  Priorizar agrupamento por curso e semestre, paginação de detalhes, uma
  consulta de opções leve no Início e reaproveitamento de fixtures por
  versão. Medir concorrência antes de alterar a geração das exportações.
- `npm.cmd test` passou com 16 testes. `npm.cmd run check`,
  `npm.cmd run build` e `npm.cmd run verify:local` passaram. A verificação
  Multi-Zones rodou com e sem TSV de Pagantes. O navegador foi usado para
  conferir navegação, filtros e estados de fonte.
- A revisão tem escopo sintético. SQL Server, desempenho institucional,
  autorização do portal e aceite de Talita seguem pendentes. Matheus e os
  responsáveis pelas fontes precisam confirmar lotação, cobertura e a regra
  de Formados. Talita pode validar o fluxo de consulta com essas definições.

## Conferência do PDF completo com o recorte das telas — 30/11/2026

Tela, PNG e PDF usam os mesmos modelos de gráfico. O PDF inclui os cartões
de valor único do Panorama, os totais dos grupos de Comparação e a contagem
de vínculos sem Horas Reais informadas. A capa identifica o departamento.
Os filtros ao final são os efetivamente aplicados em cada análise, sem
duplicar o departamento. O relatório completo usa os filtros iniciais das
telas para o departamento escolhido no Início. Filtros personalizados
acompanham a exportação individual.

O consolidado em Todos requer o agregado correspondente do extrato de
Pagantes. Se o recorte solicitado não existe no extrato, o PDF indica a
indisponibilidade. A verificação local cobre a falta do extrato, um extrato
sem o agregado Todos e outro com esse agregado.

Foram renderizadas e conferidas as 33 páginas de Todos e as 21 de ADM,
incluindo capa, gráficos, contexto e anexo de turmas. Os títulos, legendas,
cartões e filtros extraídos dos PDFs conferem com o modelo das telas. Os
PNGs de cada tela conferem byte a byte com o ZIP do mesmo recorte. Build,
checagem de tipos, 16 testes offline e verificação via Multi-Zones passaram.
O ambiente local continua com o lote fictício do Caio. Validação no SQL
Server e revisão por Matheus e Talita seguem pendentes.

## Comparação dos gráficos do Next.js com o Streamlit — 30/11/2026

As oito análises foram comparadas com suas definições no Streamlit. O
Panorama ganhou a distribuição por departamento, em linhas com matrícula,
e usa o cartão de valor quando há uma categoria só. Comparação mantém as
barras agrupadas horizontais na tela e verticais no PDF. O Histórico mantém
linhas de totais e gráficos empilhados por quadro conforme a cobertura e
a extensão do recorte. Carga horária usa a variante de um ou vários quadros,
incluindo barras centralizadas de horas no primeiro caso. Gratificações
empilha por função e quadro apenas quando há vários quadros no recorte.

A Análise Geral de Alunos usa as legendas das quatro séries do Streamlit e
inclui o gráfico do último semestre do fluxo sintético quando há mais de um
curso com resultados no recorte. Bolsas conserva os três gráficos de
referência, com cursos ordenados por registros e categorias de ingresso
distintas. Os dois gráficos de Pagantes mostram o total de referência acima
da pilha, sem incorporá-lo aos segmentos nem à escala.

Build, checagem de tipos, 16 testes offline e verificação das oito análises
via Multi-Zones passaram. Foram conferidos recortes de um e vários quadros,
de um e vários cursos, e os PDFs e downloads com o lote fictício do Caio.
Histórico por quadro e Pagantes também foram verificados com amostras
fictícias separadas. O ambiente local foi reiniciado com o lote do Caio.
O Indicador de CH do Panorama aguarda vínculo validado entre fontes.
Formados aguarda a definição sobre FO. A revisão com Matheus e Talita e o
teste no SQL Server seguem pendentes.

## Revisão das análises e exportações do Next.js — 30/11/2026

A Análise Geral de Alunos e as cinco páginas de Docentes exibem os gráficos
que já estavam definidos nos relatórios. Pagantes exibe os dois gráficos
empilhados quando o extrato está configurado. Bolsas, Alunos e Docentes usam
o mesmo painel de gráfico, com tabela recolhível e PNG do recorte. O PDF
individual está visível também em Geral de Alunos. Os PNGs e CSVs têm nomes
distintos. O ZIP inclui os PNGs dos gráficos. O PDF de Comparação registra
os quadros e categorias aplicados a cada grupo.

Build, checagem de tipos, 15 testes offline e a verificação via Multi-Zones
passaram. A verificação percorreu o Início e as oito análises, incluindo
Pagantes com e sem um TSV fictício preparado para o teste. No navegador foi
conferida a mudança de período em Geral de Alunos e a tabela do gráfico.
Em 2026.2, a tabela mostrou 32 matriculados e 11 bolsistas, com Formados
sem cobertura. Os dois gráficos foram conferidos também no PDF.

O ambiente local permanece com a base fictícia do Caio. Aguarda-se o
extrato de Pagantes, a definição sobre o código FO em Formados, a revisão
com Matheus e Talita e a validação no SQL Server.

## Identidade visual de Bolsas na tela e nas exportações — 30/11/2026

A Análise Corrente de Bolsas usa os mesmos cartões, painéis, botões e tabelas
das demais análises. O desenho dos eixos, escalas, valores e legendas agora é
compartilhado entre a tela, o PDF vetorial e os PNGs. O PNG usa a moldura
dos demais downloads, com faixa amarela e identificação dos dados fictícios.
As três visualizações e seus recortes seguem a definição anterior.

Conferidos no navegador os três painéis e a tabela de matrículas. Conferidos
o PDF de Bolsas, os três PNGs e uma amostra do consolidado de ADM. Build,
tipos, 15 testes offline e verificação via Multi-Zones passaram. O ambiente
local usa o lote fictício do Caio. Revisão com Matheus, Talita e o responsável
pela marca, além da validação no SQL Server, seguem pendentes.

## Três gráficos da Análise Corrente de Bolsas — 30/11/2026

A tela e o PDF exibem, na ordem das imagens de referência, bolsas por forma
de ingresso e curso/programa em colunas empilhadas, matrículas com bolsa
em barra horizontal empilhada e bolsas por faixa percentual em barras
horizontais. Cada gráfico da tela tem unidade, tabela recolhível e download
PNG. O ZIP inclui os três PNGs e os CSVs do recorte. Faixas com zero ficam
fora do gráfico e disponíveis no CSV. A legenda segue as categorias do recorte.

Build, tipos, 15 testes offline e verificação de tela e downloads via
Multi-Zones passaram. A tela foi conferida no navegador e o PDF foi
renderizado no recorte fictício de 2026.2. O ambiente permanece local.
Revisão de leitura com Matheus e Talita e validação no SQL Server pendentes.

## Layout compacto e formatação uniforme dos gráficos no PDF — 30/11/2026

O relatório agrupa indicadores e gráficos da mesma análise quando a página
tem espaço. Barras simples, barras agrupadas, gráficos empilhados e linhas
seguem os tipos e as legendas do relatório de referência. Títulos, fontes,
espaçamento e eixos usam o mesmo padrão. Nos três gráficos de Carga horária,
cada quadro mantém a mesma cor.

O relatório de ADM ficou com 23 páginas. Conferidos visualmente o recorte
de ADM e os modelos de Histórico por quadro e Pagantes com amostras fictícias
separadas. Build, tipos, 15 testes offline e verificação via Multi-Zones
passaram. O ambiente local foi reiniciado com a base fictícia do Caio.
Revisões com Matheus, Talita e o responsável pela marca seguem pendentes,
assim como a validação no SQL Server.

## Gráficos do PDF de ADM alinhados ao relatório de referência — 30/11/2026

O PDF anexado de ADM orientou o desenho das páginas de gráficos, com grade,
unidades, valores anotados, numeração e faixas semestrais nas séries mensais.
O Panorama ganhou gráficos separados de quadro e categoria funcional. O
Histórico distingue totais de pessoas e presenças por quadro. Gratificações
usa séries por quadro, e Pagantes exibe o total de referência acima da pilha.
O indicador de CH do cadastro atual segue indisponível no Panorama e o
indicador por semestre permanece na análise de Carga horária.

Conferidas as 29 páginas de ADM com os dados fictícios do Caio. Os gráficos
de Histórico por quadro e de Pagantes foram conferidos com amostras
fictícias separadas, pois o lote disponível não cobre esses resultados.
Build, tipos, 15 testes offline e verificação via Multi-Zones passaram.
Ambiente local reiniciado. Revisão de Matheus e Talita, validação da marca
e teste no SQL Server seguem pendentes com os responsáveis.

## Modelos de gráficos do Streamlit no PDF do Next.js — 30/11/2026

Os gráficos voltaram a seguir as especificações por análise. Histórico,
Gratificações e Alunos usam linhas nas séries temporais; a comparação usa
barras agrupadas e um gráfico de participação quando o percentual está
disponível. Carga horária usa as distribuições existentes de indicador,
Horas Reais e CH Contratada. Bolsas usa barras empilhadas no recorte e por
forma de ingresso. Em Pagantes, as colunas empilhadas têm um marcador
separado para o total de referência. Ausências nas séries ficam como lacunas.

PDF consolidado de 34 páginas e PDF filtrado de ADM conferidos visualmente.
As colunas de Pagantes também foram conferidas com um extrato de teste
independente, pois o lote do Caio ainda aguarda essa fonte. Build, checagem
de tipos, 15 testes offline e verificação via Multi-Zones passaram. Matheus e
Talita podem revisar os gráficos na aplicação local. A revisão de marca e a
validação no SQL Server permanecem pendentes com os responsáveis.

## PDF do Ambiente de Análises Acadêmicas — 30/11/2026

O PDF do Next.js recupera o formato 16:9 do Streamlit, com capa editorial,
roteiro no relatório completo, cartões de indicadores, gráficos vetoriais,
filtros e observações. O anexo de carga horária agrupa turmas por quadro e
docente e repete cabeçalhos nas continuações. As demais tabelas detalhadas
ficam disponíveis na aplicação e nas exportações CSV e ZIP.

Build, checagem de tipos, 14 testes offline e a verificação via Multi-Zones
passaram. Todas as 25 páginas do consolidado fictício foram renderizadas e
conferidas visualmente. Também foi conferido o PDF filtrado de ADM em 2026.2,
com 6 vínculos, 2.036 Horas Reais e o anexo de turmas. Pagantes × Bolsistas
continua aguardando fonte fictícia própria. Matheus e Talita podem revisar a
leitura do novo PDF. A revisão institucional da marca e a validação no SQL
Server seguem pendentes com os responsáveis. Sem acesso a dados reais.

## Fluxo de consulta do Ambiente de Análises Acadêmicas — 30/11/2026

Os formulários avisam quando o recorte foi alterado, validam o intervalo
antes do envio e levam aos resultados depois de aplicar. O recorte aplicado
fica disponível junto dos downloads. Em Docentes, o centro restringe os
departamentos. Em Alunos, as opções acadêmicas acompanham o recorte,
as opções de bolsa acompanham o semestre e os filtros adicionais podem
ser recolhidos. Em tela estreita há um atalho de volta aos filtros.

Conferidos no navegador a troca de competência e semestre em Bolsas,
a troca de centro e o CSV filtrado de ADM, o retorno aos filtros no
celular e o bloqueio de intervalo invertido no Histórico. Os indicadores
continuam a usar as regras e fontes documentadas nas análises. Build,
checagem de tipos, 14 testes e verificação local via Multi-Zones passaram.

## Interface do Ambiente de Análises Acadêmicas — 30/11/2026

O novo nome aparece no Início, no cabeçalho, na aba do navegador e nos novos
PDFs e PNGs. O Início organiza os atalhos por área e oferece acesso direto
ao relatório completo. Docentes e Alunos têm navegação própria com indicação
da análise ativa. As exportações de Docentes ficam juntas no cabeçalho dos
resultados e os indicadores receberam destaque visual.

A interface foi conferida no navegador em tela larga e estreita com dados
fictícios, incluindo um recorte do CTC. Os 13 testes, o build, a checagem de
tipos e a verificação local via Multi-Zones passaram.
[Execução local](../web/README.md)

## Alunos, relatórios e Multi-Zones em Next.js — 30/11/2026

O Início reúne Docentes, Alunos e o relatório completo. Alunos tem séries
semestrais e por curso, Análise Corrente de Bolsas e importação de extrato
agregado para Pagantes × Bolsistas. O lote fictício `ce22d45` fornece 40
cadastros, 196 registros acadêmicos e 42 movimentos de bolsa. Formados fica
sem valor até Caio confirmar o tratamento de FO diante da regra FR/TD.
Pagantes × Bolsistas aguarda o extrato próprio do Caio. O fluxo com
extrato foi testado com um TSV de contrato separado do lote.

O PDF inclui gráficos, tabelas, recorte e anexo docente. Os ZIPs incluem
CSVs, PNGs e contexto. A validação local passou em duas aplicações Next.js
com `rewrites`, com testes offline, compilação, rotas, filtros, arquivos de
marca, CSV, PNG, ZIP e PDF. No recorte inicial de 2026.2, a Análise Geral
mostrou 32 matriculados e 11 bolsistas. Em Bolsas, com todos os níveis,
são 36 matrículas, 12 com bolsa e 36 movimentos entre elas.

Homologação institucional pendente. Caio e DBA confirmam campos, fontes
e SQL Server. A DSI fornece o portal e o contrato de sessão e autorização.
Gustavo aprova o acesso, e Talita e Matheus validam os indicadores antes
da publicação. [Execução e verificação local](../web/README.md)

## Carga horária de Docentes em Next.js — 30/11/2026

A análise em `/vrac/docentes/carga-horaria` traz Horas Reais, CH Contratada,
Indicador de CH e detalhe por turma. O recorte usa centro, departamento de
alocação, semestre, quadro da fonte de horas, categoria e situação do
cadastro. Os CSVs de docentes e turmas repetem os filtros aplicados.
O lote fictício `ce22d45` traz 48 registros de carga e 84 registros de
planejamento em dois semestres. Build e dez testes offline passaram.
A conferência HTTP em ADM 2026.2 confirmou 6 vínculos ativos, 2.036 Horas
Reais, 2.160 horas contratadas no CSV e 12 linhas de turma. Os créditos
e a CH Real na disciplina seguem separados conforme D-040. A integração com SQL Server e a
conferência institucional da unidade e das faixas ficam para quando Caio
orientar. [Execução com a amostra](../web/README.md)

## Gratificações e funções em Next.js — 30/11/2026

A análise em `/vrac/docentes/gratificacoes` apresenta vínculos distintos,
registros de gratificação e a indicação de dupla função do cadastro atual.
Há recortes por gratificação, departamento de alocação, competência e
quadro, com CSV do resumo, dos lançamentos e da comparação por vínculo.
A amostra fictícia do Caio (`ce22d45`) traz 80 lançamentos e permite a
execução local em arquivo. Build e oito testes offline passaram. A
conferência HTTP confirmou 7 vínculos ativos com 70 registros, 2 vínculos
com dupla função, os CSVs filtrados de INF e a rejeição de intervalo
invertido. Atos e vigências dependem de fonte própria.
A validação do SQL Server fica para o direcionamento do Caio.
[Execução com a amostra](../web/README.md)

## Histórico de Docentes em Next.js — 30/11/2026

O histórico em `/vrac/docentes/historico` mostra pessoas distintas por
competência e semestre, cobertura e CSV. O recorte usa departamento histórico,
intervalo e categoria. O quadro seleciona uma série adicional. A amostra
do Caio (`ce22d45`) tem 240 linhas, dez competências e apenas o lote 1.
Mantidas as regras de elegibilidade do Streamlit. Build e sete testes
offline passaram. A verificação HTTP confirmou os totais de cobertura na
tela e a distinção entre outubro com zero e novembro sem dados no CSV.
A validação da fonte SQL fica para o direcionamento do Caio.
[Execução com a amostra](../web/README.md)

## Comparação entre grupos de quadro em Next.js — 30/11/2026

A comparação por departamento usa dois grupos de quadro e categoria sobre
o mesmo recorte. A tela informa vínculos de cada grupo e a interseção. A
participação segue a regra de inclusão entre grupos do Streamlit. O CSV
reaplica os filtros do resultado.

O desenvolvimento segue com um modo explícito de amostra fictícia em
arquivo. A conferência HTTP com a projeção local do lote `ce22d45` confirmou
22 vínculos ativos no Panorama, 6 na tabela e no CSV do recorte INF e rejeição
de quadro inexistente. Build e seis testes offline aprovados. A validação
com SQL Server aguarda direcionamento do Caio. [Execução local](../web/README.md)

## Primeira tela de Docentes em Next.js — 30/11/2026

A zona local em `web/` traz a composição do cadastro docente com filtros de
Centro, Departamento, Quadro e Situação, tabela e CSV por recorte. O adaptador
usa a projeção de quatro campos de `vrac.vw_docentes_cadastro` da base de teste
do Caio. O acesso usa uma credencial de leitura e TLS com validação de
certificado. [Execução e verificação](../web/README.md)

A compilação, a checagem de tipos e os quatro testes do módulo passaram. Com
as linhas do cadastro fictício fornecidas a um driver simulado durante o
teste, a tela e o CSV reproduziram a referência Python (22 vínculos ativos,
24 em todas as situações). Também foram conferidos os filtros no navegador,
o download do CSV, o recorte vazio e o encaminhamento por um proxy local.

A integração com o motor SQL Server continua pendente. O diagnóstico do
ambiente em 30/11/2026 encontrou Docker ausente, WSL e Plataforma de Máquina
Virtual desabilitados na VM Windows e erro 740 do DISM por falta de
elevação. O Windows convidado não detectou as extensões de virtualização.
A instalação depende do administrador do host e do Windows convidado, ou
de um ambiente Docker autorizado. Os quatro testes offline foram repetidos
com sucesso. [Roteiro da validação ponta a ponta](../web/README.md#validar-de-ponta-a-ponta-com-o-sql-server-fictício)
A leitura de dados institucionais e a publicação ficam para a homologação.

## Anexo docente no branding e coluna de Créditos — 24/11/2026

O anexo **Disciplinas por professor** do PDF segue o desenho da tabela da tela.
Cada quadro tem cabeçalho amarelo com Nome fictício, Categoria Funcional,
Indicador de CH, Horas Reais, CH Contratada e Cobertura. As disciplinas ficam
recuadas sob o professor, com cabeçalho neutro e linhas finas. O Indicador de CH
recebe os mesmos fundos da tela. Cores e fontes vêm dos tokens. O mapa de tons
passou a `vrac/indicators.py`, usado pela tela e pelo PDF.

A coluna **Carga horária da disciplina** saiu da tela, do PDF e do CSV de turmas.
O modelo semântico mostra que `V_PLANEJAMENTO` não tem esse campo. Matheus
escolheu mostrar **Créditos** (`NO_CREDITOS`), que já vem no lote publicado, ao
lado de **CH Real na disciplina** e **Vagas ocupadas**. Horas Reais do professor
seguem da fonte dedicada. Não há conversão de créditos em horas.
[Decisão D-040](DECISIONS.md).

Arquivos alterados: `pdf_slides.py`, `workload_detail.py`, `academic.py`,
`academic_data.py`, `faculty_presentation.py`, `branding.py`, `indicators.py`,
`ui_kit.py`, `dev/workload_reconciliation.py`, os testes do PDF e da tela e o
guia do PDF. A versão 0.1.17 reúne essa atualização para a `main` do app online.

Passaram 673 testes offline, com um teste de integração fora da seleção. Ruff e
formatação aprovados. Comando da suíte:
`.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --basetemp=.cache/pytest-anexo-branding`.
O anexo foi renderizado com dados sintéticos e conferido em imagem, com
continuação de página, professor sem turmas, zero e ausente. Banco, Supabase e
a versão hospedada ficaram fora dessa verificação.

O identificador visual continua provisório, sem homologação institucional.
Matheus e Talita conferem o anexo com um recorte real na versão hospedada.
A lista de colunas da view física pode ser conferida com a DSI pela consulta de
metadados. [Uso do anexo](guides/PDF_CONSOLIDADO.md#disciplinas-por-professor).

## Carga horária da disciplina e layout do anexo docente — 24/11/2026

A versão 0.1.16 reúne essa atualização para a `main` do app online.

Em **Docentes → Carga horária dos professores**, a tabela de Horas Reais segue
a estrutura do anexo nominal. Os professores são agrupados por quadro e as
disciplinas ficam recuadas sob a linha do docente. A tela reúne código, nome
e turma na primeira coluna da subtabela. A identificação dos docentes usa
os dados pseudonimizados da aplicação.

O app e o anexo do PDF têm colunas distintas para **Carga horária da disciplina**
e **CH Real na disciplina**. O lote atual informa a CH Real do docente por turma.
A carga da disciplina está ausente. A documentação do modelo lista
`CH_REAL_PROFESSOR_DISCIPLINA`, créditos, horas de extensão e a distância em
`V_PLANEJAMENTO`. A confirmação de um campo de carga total na view física
permanece com Matheus e a DSI. [Consulta de metadados da view](../sql/diagnostics/planejamento_colunas.sql).

Arquivos alterados em `src/vrac` incluem o modelo de alocação, a projeção de
carga, a tabela docente, o estilo institucional e o anexo em `pdf_slides.py`.
O guia do PDF explica as duas medidas. Para abrir a demonstração local,
execute `.\scripts\run-demo.cmd --memory`. Passaram 673 testes offline, com um
teste de integração fora da seleção. Ruff, formatação e diff aprovados.
Comando da suíte `.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --basetemp=.cache/pytest-carga-disciplina-release`.
A prévia sintética no Chrome e o anexo em PDF foram conferidos,
inclusive em continuação de página, com zero, ausência e valores distintos.
Na preparação da versão, três testes da tabela e do PDF passaram novamente.
O lock foi conferido offline.
Matheus/Talita ainda conferem o recorte com a fonte. Banco e hospedagem
autenticada ficam fora dessa verificação offline.

## Pagantes x Bolsistas com dados do Supabase — 24/11/2026

O lote agregado foi publicado e conferido no projeto da PoC. São 222 linhas
por departamento, curso e semestre, com 7 departamentos e 24 semestres de
2015.1 a 2026.2. A importação conciliou os 11 recortes de referência. A
transação comparou as contagens e os valores linha a linha antes de publicar.
A migração registrada é `20261124134426_vrac_pagantes_bolsistas`.

A versão 0.1.15 abre **Alunos → Análise de Pagantes x Bolsistas** na origem
institucional. A tela, o PDF do recorte e o relatório completo leem o lote
publicado. O acesso usa a sessão e os departamentos de Alunos. Os filtros de
Centro, Departamentos, Curso/Programa e semestre seguem o padrão existente.
Os arquivos identificam a origem agregada. O Direito fica fora da cobertura
deste lote. A VM também pode usar um extrato agregado configurado para conferência.
[Uso e configuração](guides/ORIGENS_E_PUBLICACAO.md#pagantes-x-bolsistas).

Arquivos principais: a migração e a prova de autorização em `supabase/`,
`sql/payments_remote_*.sql`, `src/vrac/dev/payments_remote.py`,
`src/vrac/db/institutional_payments.py` e os roteiros de Alunos e PDF.
[Comandos de operação](operations/SUPABASE.md#carga-agregada-de-pagantes-x-bolsistas).
No PostgreSQL local com Auth fictício, passaram isolamento de departamento,
bloqueio de leitura anônima e de escrita, revogação de sessão, nulos e zeros,
repetição da carga e rollback. O Advisor de segurança manteve o aviso existente
de proteção de senhas no Auth, a ser avaliado pela DSI.

Passaram 673 testes offline, incluindo a tela e o PDF com a origem agregada.
Um teste de integração ficou fora da seleção. Ruff, formatação, lock offline e
diff aprovados. Comando da suíte:
`.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --basetemp=.cache/pytest-pagantes-supabase-release`.

Matheus e Talita conferem o acesso autenticado da versão hospedada e conciliam
um recorte com o painel. A carga usa a autorização institucional vigente de
Alunos. A sessão do agente executou as provas com dados fictícios no PostgreSQL
local e a conferência da carga na PoC.

## Organização do Git e versão 0.1.14 — 24/11/2026

A revisão de Horas Reais e disciplinas por professor já integrava a versão
0.1.13 da `main` no commit `236047d`. A versão 0.1.14 reúne os ajustes pendentes
de Pagantes x Bolsistas no PDF do recorte e no Relatório completo da VM.
O PDF leva os dois gráficos por semestre e os filtros efetivos de Alunos.
[Uso e configuração](guides/PDF_CONSOLIDADO.md#pagantes-x-bolsistas--24112026).

O registro `8404bb2` foi enviado à branch `entrega/supabase-interface-20261105`.
As cópias integrais de DECISIONS, PLAN, PROJECT_CONTEXT e STATUS foram verificadas
por hash e preservadas na VM em `docs/historico-operacional.local/2026-11-24/`.
Git e Docker excluem esse diretório, os relatórios nominais e os temporários de
teste gerados na raiz.

As alterações versionadas incluem os módulos de exportação em `src/vrac`,
os testes de Pagantes x Bolsistas, os guias em `docs/guides`, o lock e as
exclusões do repositório. Para conferir a aplicação com dados fictícios,
execute `.\scripts\run-demo.cmd --memory`. O teste padrão pode ser repetido com
`.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider --basetemp=.cache/pytest-source-control-20261124`.
Passaram 669 testes offline, com um teste de integração fora da suíte padrão.
Ruff, formatação, lock offline e diff aprovados.

Matheus e Talita conferem o download com login e os filtros em um recorte da VM.
A validação autenticada do ambiente publicado e a integração com banco real
ficam fora da verificação offline desta organização.

## Download em um clique e avisos no ícone ⓘ — 11/11/2026

Pedido de Matheus (D-039), após atualizar a `main` local com a origem pseudonimizada.

**O que mudou para quem usa:**

- **Início › Gerar relatório completo (R01–R06):** baixa o PDF na hora, sem trocar de aba.
- **Sem seletor “Origem dos dados”:** no Supabase, a origem é sempre a pseudonimizada.
- **Baixar relatório:** *Baixar PDF*, *Baixar dados (ZIP)* e *Relatório completo R01–R06
  (PDF)*; com várias análises, botões de seleção definem o que entra no PDF. No Supabase,
  todos os downloads saem no mesmo clique.
- **Ícone ⓘ:** regras, avisos, limitações e notas da fonte (inclusive “IDs não são
  matrículas reais…”) ficam num ícone no canto do título, não mais em faixas amarelas.
  A faixa do topo mostra só a natureza dos dados.

| Verificação | Resultado observado |
|---|---|
| Suíte offline (`pytest`) | **581 aprovados, 5 ignorados** (sqlalchemy ausente no Mac; testes de Windows) |
| Ruff `check` / `format --check` | Aprovados |
| Chromium headless, origem memória | PDF completo baixado com um clique no Início, sem trocar de aba; PDF de R04 baixado; ícone ⓘ aberto; 390 px conferido; sem erros de console |
| Chromium headless, página mínima | Link de download acionado sozinho dentro do iframe, como no modo Supabase |

**Não executados:** Supabase/Cloud com login real e dados pseudonimizados; Safari e
Firefox (o download automático pode ser bloqueado; o link fica como alternativa);
navegação por teclado e leitor de tela.

**Riscos:** o relatório completo do Início usa sempre o intervalo completo e os filtros
iniciais, sem filtros adicionais. Calcular as seis análises e desenhar os gráficos pode
levar alguns segundos sem resultado visível no modo local. A demonstração sintética no
Supabase deixa de ser acessível pela hospedagem.

**A validar:** Matheus e Talita — se o ícone ⓘ é fácil de achar e se a faixa do topo
deve continuar; se o relatório completo do Início deve aceitar filtros.

## Exportação do PDF em todas as telas — 10/11/2026

Pedido de Matheus (D-038): bloco único **Baixar relatório** (seleção do PDF, PDF, ZIP e
atalho do relatório completo) no topo dos resultados do Panorama, das análises docentes e
de Alunos; botão **Gerar relatório completo (R01–R06)** na página inicial.

| Verificação | Resultado observado |
|---|---|
| Suíte offline | **549 aprovados, 5 ignorados** (sqlalchemy ausente no Mac; testes de Windows) |
| Novos testes | Relatório completo pela página inicial; PDF real do Panorama com R01 e R03 |
| Navegador headless | Início, bloco no Panorama e relatório completo pela página inicial; PDF de 1,1 MB baixado; sem erros de console |

**A validar:** Matheus e Talita — posição do bloco e se o PDF do Panorama deve incluir o
histórico mensal. **Não executado:** Supabase/Cloud com login real.

## Navegação por área e página inicial interativa — 10/11/2026

Matheus achou a interface pouco intuitiva: página inicial só informativa e análises
espalhadas entre "Análise docente" e "Análises por período". Decisão em D-037.

**O que mudou para quem usa:**

- Abas superiores por área: **Início · Docentes · Alunos · Financeira (em breve) ·
  Projetos patrocinados (em breve)**.
- **Docentes:** seletor horizontal com Panorama docente, Grupo QP e geral, Evolução
  docente, Funções, Carga horária e Relatório completo (R01–R06, PDF e ZIP).
- **Alunos:** Matrículas e alunos (R06).
- A base é lida ao abrir a aba; o passo "Carregar dados" deixou de existir. Filtros e
  resultados ficam guardados ao trocar de análise.
- **Início:** atalho *Comece rápido* (análise + departamento → resultado calculado) e
  cartões por área com um botão por análise.
- Financeira e Projetos patrocinados: só aviso e "Voltar ao início"; nenhum dado.

| Verificação | Resultado observado |
|---|---|
| Suíte offline (`pytest`) | **530 aprovados, 5 ignorados**, 1 excluído, ~27 s |
| Ignorados | 3 exigem `sqlalchemy` (extra `sqlserver` não instalado: falta `unixODBC` no Mac), 2 são exclusivos do Windows |
| Ruff `check` / `format --check` | Aprovados |
| Navegador headless (Playwright, local, origem memória) | Início, Docentes, Carga horária calculada, Alunos, Financeira e Início em 390 px renderizados; sem erros de console |

**Arquivos:** novo `src/vrac/navigation.py`; alterados `ui.py`, `academic_ui.py`,
`organisation_ui.py`, `branding.py`; testes de interface atualizados
(`test_interface_navigation`, `test_academic_ui`, `test_student_ui`, `test_faculty_page`,
`test_table_presentation`, `test_department_hierarchy_ui`, `test_verification`,
`test_feedback_exports`, `test_supabase`). Fórmulas, consultas e exportações sem mudança.

**Não executados:** Supabase/Cloud com login real, navegação por teclado e leitor de tela,
validação de Talita.

**Riscos:** as chaves de estado da R06 mudaram de `suite_*` para `alunos_*`. O relatório
completo R01–R06 (PDF do commit a289092) fica em Docentes › Relatório completo e usa o
recorte de Docentes, inclusive quando acionado pela aba Alunos. A cor de destaque do seletor
(preto) e o cinza das abas "em breve" seguem a paleta provisória (Q-012).

**A validar:** Matheus e Talita — se a divisão por área e os nomes curtos das análises são
claros; se as abas "em breve" devem aparecer para Talita.

## Preparação do commit solicitado — 10/11/2026

Matheus solicitou commit e envio ao GitHub das alterações acumuladas: PDF consolidado,
seleção de análises, ajustes de apresentação, cenário sintético e documentação.
Arquivos internos locais e saídas geradas permanecem excluídos do Git.

Verificações desta tarefa:
- `python -m pytest -q -p no:cacheprovider --basetemp tmp/pytest-commit-20261110`:
  **554 passaram e 1 teste de integração foi excluído**, em 152,96 segundos.
- `python -m ruff check src tests scripts/export-synthetic-pdf.py`: aprovado.
- `python -m ruff format --check src tests scripts/export-synthetic-pdf.py`:
  97 arquivos aprovados.
- `.tools/uv/uv.exe --cache-dir .cache/uv lock --check --offline`: aprovado;
  cache local utilizado após bloqueio de acesso ao cache padrão.
- `git diff --cached --check`: aprovado antes do commit.

Python utilizado: `.venv/Scripts/python.exe`. Envio previsto por `git push origin main`.
Nenhuma alteração funcional adicional, avanço de fase ou execução de deploy nesta
tarefa. Banco, integração institucional e revisão visual não executados.
Permanecem as validações de apresentação por Matheus/Talita e de identidade visual
pelo responsável institucional; DSI/DBA sem nova ação exigida por este commit.
Links para materiais locais excluídos continuam disponíveis somente no ambiente local.

## Extração individual pseudonimizada — 10/11/2026

Matheus solicitou identificadores fictícios consistentes entre consultas, preservando
linhas individuais para teste. Preparado pacote SQL local de leitura com HMAC e chave
privada preenchida apenas pelo operador fora do workspace. Pessoas e vínculos têm
IDs separados; nomes/identificadores diretos e dados pessoais desnecessários removidos.
Oferta compartilhada preservada; atributos analíticos restantes continuam restritos,
sem alegação de anonimização. Lista de pessoas e cadastro por vínculo separados.
[Pacote, execução e limites](operations/departamentos.local/pseudonimos/LEIA_ME.md).
Cinco testes offline passaram com dados sintéticos e primitivas de referência;
SQL Server, desempenho e integração não executados. App inalterado, sem conexão,
publicação ou avanço de fase. Não existe chave real no pacote nem dados reais lidos.

## Restrição de saída e conferência IND — 10/11/2026

Matheus informou que a consulta de cadastro mostra todos os docentes esperados
em IND. Confirmação humana de presença; não comprova exclusividade, unicidade,
horas ou outros departamentos. Solicitou saída sem dados sensíveis.
Preparado resumo local somente com total de vínculos distintos, sem registros
individuais. O pacote detalhado anterior contém dados pessoais e não atende à
restrição de compartilhamento; não enviar suas saídas ao agente. Hash de CPF não
é anonimização. Nenhum resultado individual foi recebido ou armazenado.
App e consultas detalhadas não foram alterados; nenhuma execução SQL Server.

## Unidades compartilhadas de oferta — 10/11/2026

Matheus informou que CPE e UCB oferecem disciplinas para vários cursos com docentes
de diferentes departamentos do CTC. Mantida seleção pela alocação atual do docente;
oferta compartilhada não muda sua unidade de seleção. As consultas locais de turmas
e horários já preservam oferta externa por vínculo. Documentados execução no SSMS,
parâmetros e conferência de turmas compartilhadas no guia local da matriz. Códigos
na fonte e inclusão dessas atividades nas Horas Reais ainda exigem conferência.
Somente documentação alterada; SQL/app inalterados, sem conexão ou avanço de fase.
Testes não repetidos nesta complementação; conferência estática dos blocos 06/10.

## Matriz e consultas comuns — 10/11/2026

Verificação offline aprovada: 11 consultas com referências conferidas no modelo e
parâmetros compilados; dois SQL de fatos executados em SQLite em memória para seis
departamentos fictícios, incluindo duplicação cadastral, oferta externa, nulo/zero
e entradas adversas. Correspondência SSMS/arquivos conferida. SQL Server, DAX,
integração, suíte completa e desempenho não executados. Comando e detalhes no guia local.

Matheus definiu departamento pela alocação do docente e solicitou consultas iguais
para IND, Economia, Direito, Letras, Engenharia Elétrica e Informática. Preparados
matriz e SQL de leitura locais a partir do modelo fornecido em base, usando a
alocação atual e o recorte inicial de quadros/situações da extração IND anterior.
Cobertura desse recorte nos outros departamentos e seus códigos ainda precisam
ser conferidos. Histórico passa a representar a coorte atual neste pacote; o app
não foi alterado. Matrículas acadêmicas não têm fonte/relação suficiente no modelo
fornecido; vigências administrativas requerem evidência e classificação próprias.
[Entrega local, parâmetros e validação](operations/departamentos.local/MATRIZ.md).
Nenhuma conexão, execução SQL Server, integração, avanço de fase ou publicação.

**Verificação do feedback PDF:** 552 testes passaram na suíte completa; uma expectativa
antiga de legenda dos gráficos R04 foi corrigida e os 13 testes afetados passaram no
reteste. Suíte completa não repetida após o ajuste final. Ruff aprovado; PDF renderizado
e revisado visualmente. Banco e publicação não executados. Detalhes no guia abaixo.

**Feedback do PDF — 09/11/2026:** revisão de vocabulário, data em Brasília,
funis de carga, notas resumidas e cenário local de apresentação com 14 docentes.
Fixtures de teste preservadas; sem alteração de banco remoto, avanço de fase ou
publicação. [Entrega, comandos e pendências](guides/FEEDBACK_PDF.md).

# Estado da entrega

## Consulta local para validação de Engenharia Industrial — 09/11/2026

**Arquivo final solicitado para SSMS:** população fechada na lotação atual IND,
PROF PRINCIPAL/PROF QCI e ATIVO/AFASTADO. Removidas inclusões por lotação histórica
e oferta com professor externo. Recorte 2026 e antecedentes/contexto documentados
preservados; uma grade. SQL completo, prévia e guia locais atualizados. Teste do
predicado em SQLite e conferências estruturais passaram; SQL Server/desempenho
não executados. Matheus confere execução; DBA diagnostica se persistir lentidão.


**Filtro docente confirmado:** DISTINCT informado por Matheus identificou
PROF PRINCIPAL e PROF QCI, além de administrativos/estágio. Extração e prévia
limitadas aos dois quadros docentes atuais, com IND, ATIVO/AFASTADO e fatos de
2026 preservados. Guia atualizado; teste offline do predicado passou. SQL Server
e desempenho não executados; Matheus confere o resultado ao executar no SSMS.
Histórico dos selecionados conserva seus quadros originais.


**Retorno da prévia:** Matheus compartilhou registros com IND/ENGENHARIA INDUSTRIAL,
ATIVO e AFASTADO, incluindo vínculos administrativos e estágio. Sigla IND confirmada
no cadastro; DEI retirada das consultas locais. Extração bruta preservada, sem
converter todos os vínculos em docentes. Guia atualizado; nenhum registro individual
armazenado. Conferência estática executada; consulta completa/desempenho não validados.


**Recorte 2026 após lentidão informada:** fontes mensais/semestrais e eventos
limitados ao ano solicitado; seleção histórica da coorte também limitada a 2026.
Preservado último cargo anterior para vigência inicial e contexto cadastral sem
historização. Prévia local de até 50 linhas em `sql/previa-industrial.local.sql`.
Guia atualizado. Conferências offline dos filtros e limites temporais executadas;
SQL Server e desempenho não testados. Matheus executa primeiro a prévia; se houver
lentidão, DBA diagnostica bloqueios/plano. Não há garantia de tempo nem mudanças
no banco. A comparação com anos anteriores fica fora deste recorte.


**Ajuste solicitado:** seleção limitada a `DESC_SITUACAO` atual ATIVO/AFASTADO,
inclusive nas fontes acadêmicas selecionadas por departamento. Histórico dos
elegíveis preservado. Conferência offline dos filtros; SQL Server não executado.
Matheus confere o recorte na reexecução do lote no SSMS. Sem cadastro/ponte
elegível, o registro não entra; a amostra não representa todos os docentes passados.

A pedido de Matheus, preparada extração SQL Server baseada no modelo semântico
fornecido em `base`: uma grade com tipos de registro separados, sem multiplicar
fatos de granularidades distintas, e identificadores pseudonimizados por execução.
Consulta e guia internos ficam locais, ignorados via `.git/info/exclude`:
`sql/extracao-industrial.local.sql` e `docs/guides/EXTRACAO_INDUSTRIAL.local.md`.
O nome do departamento tem evidência no modelo; siglas candidatas exigem conferência.

Conferência estática offline dos campos físicos, projeções e exclusões; SQL Server,
exportação real, conciliação e importação no app não executados. Não houve conexão,
mudança do app, avanço de fase ou publicação. Matrículas discentes não estão nesse
modelo; recortes pessoais excluídos não serão validados por esta extração.
Matheus/DBA conferem fontes, sigla e vínculos; DSI/responsável pelos dados orientam
armazenamento/uso; Talita/Matheus conciliam o relatório. Pseudonimização não declara
anonimato nem autoriza envio dos registros ao agente. Alterações anteriores preservadas.

## PDF como apresentação visual — 09/11/2026

Por orientação de Matheus, o PDF passou a apresentar indicadores consolidados e
gráficos em páginas 16:9, com capa, cartões e hierarquia visual dos tokens oficiais.
Tabelas detalhadas permanecem exclusivamente na tela/ZIP. Seleção de análises,
autorização, fórmulas e avisos preservados; filtros/rastreabilidade no final.

Exemplo completo atualizado: 42 páginas, integralmente renderizadas/inspecionadas;
exemplo R01/R06: 16 páginas. Testes PDF/interface: **23 aprovados**; testes PDF
repetidos após espaçamento final: **14 aprovados**. Ruff check/format aprovados.
Arquivos: `pdf_slides.py` (novo), `pdf_export.py`, `academic_ui.py`,
`tests/test_pdf_export.py`, este estado e [guia atualizado](guides/PDF_CONSOLIDADO.md).
Comando de exemplo: `.\.venv\Scripts\python.exe scripts/export-synthetic-pdf.py`.
Aplicação reiniciada na porta 8520 com dados sintéticos em memória.
Sem banco, publicação ou novo aceite humano. Download no ambiente publicado não
executado. Matheus/Talita revisam clareza; homologação visual segue pendente.

## Seleção de análises para o PDF — 09/11/2026

Incluído o campo **Análises que entram no PDF**, com seleção múltipla das análises
calculadas. R01 também pode ser exportada isoladamente; seleção vazia não libera
download. A preparação completa restaura R01–R06. PDF contém somente as seções
escolhidas; o ZIP mantém o comportamento anterior. Gráficos desmarcados não são
gerados no download selecionado. Fórmulas, autorização e origem permanecem iguais.

Exemplo R01/R06: `output/pdf/relatorio-selecionado-R01-R06.pdf`, 18 páginas,
renderizadas e inspecionadas. [Arquivos e comandos](guides/PDF_CONSOLIDADO.md).
Verificação final: **23 testes offline aprovados** (PDF e interface), Ruff check,
format e `git diff --check` aprovados.
Sem banco, publicação ou aceite humano. Matheus valida implementação e Talita
confere a clareza da escolha; identidade visual segue pendente. Não foi executado
download manual no ambiente publicado. Sem novas dependências ou bloqueios.

## PDF consolidado implementado — 09/11/2026

Adicionadas preparação de R01–R06 e exportação PDF local a partir do mesmo
conteúdo do ZIP, com R01 explícita, marca/fontes/tokens locais, filtros aplicáveis,
paginação e identificação sintética em todas as páginas. Download autenticado
revalida a sessão também após gerar os bytes. Mudanças locais anteriores preservadas.

Exemplo completo: `output/pdf/relatorio-sintetico.pdf` (74 páginas), renderizado
integralmente e inspecionado. Revisão de Outras análises registrada, mantendo
fórmulas e ordem; refinamentos limitados à exportação e clareza do documento.
[Arquivos, comandos, evidências, riscos e validações pendentes](guides/PDF_CONSOLIDADO.md).

Testes existentes de interface/análises/exportação: **33 aprovados**. PDF e segurança
offline: **28 aprovados**; teste adicional de expiração durante a geração:
**1 aprovado** (62 no total nas execuções finais). Testes novos
incluem valores do PDF contra tabelas calculadas, cenários parcial/vazio/indisponível,
restrição de vínculos, textos extensos, gráfico mensal, seleção individual para
relatório completo e invalidação por filtros. Ruff check e format aprovados.
Sem banco, navegador manual, publicação, preparação da versão ou aceite humano.

## Feedback no Todoist · PDF consolidado e Outras análises — 09/11/2026

A pedido de Matheus, o feedback recebido foi incorporado ao
[projeto no Todoist](https://app.todoist.com/app/project/6hvgC82GJR7Fgc9R).
Foram preservadas as quatro tarefas abertas e acrescentadas duas atividades na
seção de finalização, nesta sequência:

1. [Exportar todas as análises em um único relatório PDF](https://app.todoist.com/app/task/6hxChM67cHF8QpR2):
   consolidar as análises existentes da PoC, tabelas, gráficos, filtros por análise,
   origem e avisos, com conferência offline de conteúdo e apresentação.
2. [Revisar e refinar Outras análises a partir do PDF completo](https://app.todoist.com/app/task/6hxChPJ2vCPg9QFR):
   avaliar lacunas, redundâncias, nomes, ordem e clareza; ajustar somente o que a
   revisão indicar e conferir novamente tela/PDF, preservando as fórmulas.

Preparação da versão/guia e conferência final receberam os critérios do PDF e da
revisão. A descrição do projeto registra o novo feedback e preserva o planejamento
anterior como histórico. Datas/prioridades das quatro tarefas existentes foram
mantidas; novas atividades têm prioridade P2 e nenhuma data definida. A sequência
foi documentada por links nas descrições, antes da preparação da versão/guia.

**Verificação:** releitura pelo conector confirmou seis tarefas abertas, descrições,
seção, prioridades, datas preservadas e atualização do projeto. Nenhuma tarefa foi
concluída. Arquivo alterado nesta tarefa: somente este estado; código e mudanças
locais anteriores preservados. Não há comando de execução adicional para esta
atualização de planejamento. Testes da aplicação/PDF e acesso a bancos não foram
executados; a funcionalidade ainda será implementada e conferida em tarefa própria.

**Pendências e validação:** Matheus confere implementação e testes; Talita revisa
clareza e uso do relatório e da seção; Matheus/responsável institucional revisam a
identidade visual. Sem bloqueio para registrar o planejamento. Esforço e datas das
novas atividades permanecem em aberto; DSI/DBA seguem responsáveis pelas validações
institucionais já previstas para a etapa final. Sem avanço de fase ou publicação.

## Correção do deploy no Streamlit Community Cloud — 05/11/2026

Matheus publicou no Streamlit Community Cloud e relatou app sem login, com dados
diferentes do Supabase. Causas: sem variáveis, a origem padrão é `memory`; e o Cloud
instala pelo `uv.lock`, onde `supabase` era extra opcional. O SDK virou dependência
principal. As três variáveis `VRAC_*` são configuradas em Secrets no painel do Cloud.

Simulação em ambiente limpo instalado pelo lock, sem extras e sem acesso ao Cloud:
sem variáveis, 9 filtros e nenhum login; `production` + `supabase`, formulário de
login; `production` + `memory`, bloqueado com erro. Login e cálculo no Cloud ainda
não verificados. Decisão registrada em D-036.

## Envio do código ao GitHub — 05/11/2026

A pedido de Matheus, o trabalho pendente foi enviado à branch
`entrega/supabase-interface-20261105` do repositório remoto e integrado à `main`
pelo PR #1, mergeado por Matheus.
Isso guarda o código no GitHub; **não publica a aplicação**. O processo Streamlit
continua sem hospedagem, e o deploy no ambiente existente segue como tarefa própria.

| Verificação antes do envio | Resultado observado |
|---|---|
| Suíte offline | 537 aprovados, 1 excluído, 192,81 s |
| Ruff `check` / `format --check` | Aprovados; 129 arquivos formatados |
| Varredura de segredos nos arquivos enviados, com controles positivos | Nenhuma ocorrência; a chave publicável do Supabase é pública por decisão registrada |
| Visibilidade do repositório | Consulta anônima à API retornou 404, compatível com repositório privado; `gh` indisponível para confirmação direta |

**Fora do commit:** `sql/query-professores-0alunos.sql` e
`sql/query-turma-professores-0alunos.sql`, que usam nomes físicos institucionais e
não são referenciados pelo projeto, além do diretório temporário de pytest na raiz.
Permanecem locais até decisão de Matheus. A Q-011 (autorização do remoto e dos
materiais compartilháveis) continua aberta.

## Migração sintética e autenticação Supabase — 05/11/2026

Solicitação de Matheus registrada em D-035. **Schema/dados sintéticos migrados e
leitor integrado; Supabase Auth e autorização por departamento configurados.**
Uma conta criada manualmente por Matheus foi liberada para quatro departamentos.
Ele confirmou nesta conversa: “Entrei e consegui calcular”. Isso registra login e
um cálculo por confirmação humana, sem inferir revisão completa ou homologação.

| Verificação executada | Resultado observado |
|---|---|
| Origem PostgreSQL local, conta de leitura e TLS `verify-full` | Marcador sintético válido; quatro departamentos e seis períodos |
| DDL/RPC no destino, primeiro em transação revertida | Compilação aprovada |
| Migração e conciliação do schema original | **16 tabelas, 3.926 linhas**; contagens e hashes por tabela iguais |
| Projeções tipadas para R01–R06 | **3.176 linhas**, contagens iguais às exportadas |
| Histórico de migrações | Duas migrações aplicadas e registradas |
| Supabase Auth | Cadastro público/anônimo desabilitados, JWT 900 s, novas senhas com mínimo de 12 caracteres; `config diff` sem atualizações pendentes para propriedades declaradas |
| SQL de autorização transacional | Isolamento, departamento não autorizado, zero/nulo, bloqueio de escrita e revogação aprovados; identidades/linhas de teste revertidas |
| HTTP real sem login, somente chave publicável | `vrac_options` e `vrac_snapshot` retornaram **401**; nenhum dado exposto |
| Primeira suíte completa | 474 aprovados e 60 erros de setup pelo diretório temporário do pytest sem acesso; não tratada como aprovação |
| Suíte com pasta temporária nova no projeto | 534 aprovados, 1 excluído, 148,07 s; depois incluídos três testes de login/logout e exportação |
| Testes adicionais | Encontraram e corrigiram comparação do peso tipográfico textual com inteiro no link de exportação |
| **Suíte final offline** | **537 aprovados, 1 excluído**, 159,75 s, código 0 |
| Ruff `check` / `format --check` | Aprovados; 93 arquivos formatados |
| `git diff --check` | Sem erros; avisos do Git sobre fim de linha |
| Validação humana | Matheus confirmou login e cálculo no app ligado ao Supabase |

**Arquivos desta tarefa:** novos `src/vrac/supabase_auth.py`, `auth_ui.py`,
`db/supabase_reader.py`, `dev/supabase_migration.py`, `tests/test_supabase.py`,
`config/supabase.public.toml`, `supabase/config.toml`, duas migrações SQL e teste de
autorização. Integrações em `settings.py`, `authorization.py`, `demo_data.py`,
`ui.py`, `academic_ui.py`, `ui_kit.py`, `faculty_presentation.py`, `feedback_ui.py`
e `app.py`; instalação/execução em `scripts/bootstrap.*`, `scripts/run-demo.*`,
`pyproject.toml`, `uv.lock`, configuração de exemplo e exclusões Git/Docker.
README, arquitetura, contexto, plano, decisões e este estado atualizados.
Mudanças anteriores do workspace foram preservadas.

**Execução:** `scripts\bootstrap.cmd --postgres` e `scripts\run-demo.cmd` usam
Supabase com login obrigatório. Para a instância local desta tarefa:
`scripts\run-demo.cmd --supabase 8527`. Testes:
`.venv\Scripts\python.exe -m pytest -q --basetemp .cache\PASTA_NOVA_DE_TESTE
-o cache_dir=.cache/pytest-supabase`. Detalhes de migração/manutenção no
[guia Supabase](operations/SUPABASE.md).

**Não executados:** banco institucional, deploy, navegação por teclado/leitor de
tela, sessão longa/recuperação de senha, download manual em navegador nem revisão
de todas as análises/exportações por Talita. Bytes e ausência de endpoint público
de mídia foram verificados offline; login/logout e limpeza de resultados também.

**Riscos e limites:** transferência é um snapshot, sem sincronização automática.
Pacote de transferência temporário fica fora do workspace e deve ter cópia em
armazenamento aprovado. E01 local não é executada no Supabase; conferências sobre
o snapshot permanecem. Feedback continua temporário. O processo Streamlit precisa
do ambiente Python existente; não foi hospedado no Supabase nem publicado.
`migration repair` aguardou conexão direta e foi interrompido; histórico registrado
pela Management API no formato oficial da CLI, sem alterar TLS/firewall.

**A validar:** Matheus mantém contas/liberações e preserva o pacote externo; Talita
revisa uso e arquivos; DSI/DBA validam fontes, acesso e operação institucionais na
etapa final; revisão visual permanece com Matheus e responsável institucional.
Sem bloqueio para usar a demonstração autenticada. Esta tarefa implementa o
incremento de autenticação solicitado, sem concluir fases institucionais ou publicar.

## Ferramentas de desenvolvimento · Supabase MCP — 05/11/2026

A pedido de Matheus, o servidor global `supabase` foi adicionado ao Codex com a URL,
o projeto e os grupos de recursos fornecidos na conversa. A configuração fica no
`config.toml` global do Codex, fora deste repositório. O próprio `codex mcp add`
iniciou o OAuth; após Matheus concluir a autorização no navegador, retornou
`Successfully logged in` com código 0. Não foi necessário iniciar outro login.

As skills oficiais `supabase` e `supabase-postgres-best-practices` foram instaladas
em `~/.codex/skills/`, pelo instalador de skills do Codex, a partir de
`supabase/agent-skills`, revisão `c9be0e931b7930f7d02126d04774d904c381e7d7`.
Elas ficam disponíveis no próximo turno. Nenhuma dependência da aplicação foi alterada.

| Verificação/comando | Resultado observado |
|---|---|
| `codex --version` | `codex-cli 0.166.0` |
| `codex mcp add supabase --url '<URL fornecida na conversa>'` | Servidor global cadastrado; OAuth concluído, código 0 |
| `codex mcp list --json`, filtrado para `supabase` | `enabled: true`, transporte `streamable_http`, `auth_status: o_auth`, código 0 |
| Instalador oficial com `--repo supabase/agent-skills --path skills/supabase skills/supabase-postgres-best-practices --ref c9be0e931b7930f7d02126d04774d904c381e7d7` | Duas skills instaladas, código 0; presença dos dois `SKILL.md` confirmada |

**Não executados:** `/mcp` na interface do aplicativo, chamadas às ferramentas do
servidor, consultas a banco e suíte da aplicação (não houve mudança de código).
A autenticação verificada pela CLI não comprova que esta sessão já carregou as ferramentas.
A abertura automática do navegador foi bloqueada pela política de execução;
Matheus abriu o link de autorização manualmente e concluiu o fluxo.

**Limites e validação:** a URL solicitada habilita grupos com recursos de escrita;
esta instalação não executou operações em banco nem altera as restrições do `AGENTS.md`.
Matheus deve conferir o servidor com `/mcp` após recarregar o Codex, se necessário.
DSI/DBA não têm validação nova neste cadastro; acesso institucional permanece para
a etapa final. Talita não tem ação neste incremento. Somente este registro foi
alterado no repositório nesta tarefa; mudanças anteriores foram preservadas.
Sem avanço de fase ou publicação.

## Conferência fora do menu — 05/11/2026

A pedido de Matheus (D-034), Conferir dados sintéticos deixou de ser aba e virou bloco
recolhido no fim de todas as telas, acima do rodapé. O menu ficou com Início, Análise docente,
Análises por período e o rótulo de Análise financeira. Conteúdo, filtros e regras não mudaram.

| Verificação | Resultado observado |
|---|---|
| Suíte offline completa | **515 aprovados, 1 excluído**, 165,44 s, código 0 |
| Ruff `check` e `format --check` | Aprovados em 88 arquivos |
| Chrome headless, 1366 px, memória sintética | Bloco inicia fechado, abre, mostra os registros e continua aberto ao trocar de aba; console sem erros |

**Não executados:** largura de celular, PostgreSQL sintético, teclado e leitor de tela. Os guias
históricos anteriores à D-034 mantêm o nome antigo de aba. Talita avalia se encontra o bloco.

## Tabelas visuais e gráficos primeiro — 05/11/2026

Matheus pediu tabelas mais visuais, melhor layout, uma aba não clicável de Análise financeira
com "em breve" e conversão de tabelas em gráficos, deixando a ponderação ao agente. Decisão em
D-033; leitura em [INTERFACE_E_GRAFICOS.md](guides/INTERFACE_E_GRAFICOS.md). Não houve mudança
de fórmula, SQL, fonte de dados, conexão, commit ou publicação.

- **Indicador de carga:** símbolos ▼ ● ▲ ▲▲ e demais estados, com fundo somente em tokens e
  sem vermelho, na CH Real (R01) e em Carga por vínculo (R04). Nome, indicador e horas vêm
  primeiro na tela. CSV e PNG mantêm o texto original.
- **Tabelas:** componente único `data_table`, cabeçalho preto, linhas mais altas, matrículas
  e códigos sem alinhamento de quantidade. Percentuais com uma casa na tela e ▲ ▼ ● na
  variação da R06, sem seta quando ausente.
- **Gráficos primeiro:** tabela recolhida no cartão do gráfico, com o mesmo CSV; quatro
  gráficos novos (indicador em R01 e R04, participação na R02, matriculados por curso na R06).
- **Análise financeira:** rótulo decorativo por CSS, sem aba, foco, conteúdo ou dados.
- **Defeito encontrado e corrigido:** barras nulas sumiam do eixo. No gráfico de participação
  isso escondia o SINT-A e deixava só "SINT-B 0". Agora a categoria fica com o texto "ausente".

**Ponderação:** a variação da R06 não virou gráfico, pois a linha de matriculados já mostra a
evolução e barras negativas exigiriam outro desenho; ganhou setas. A cobertura da R03 e as
listas por pessoa seguem como tabelas. A coluna do nome não foi fixada: o Streamlit a esmaece
sem permitir ajuste, e em celular ela ocuparia boa parte da largura.

**Mudanças em arquivos:** `R06/student_courses_latest.csv` e os PNGs novos entram no ZIP;
`R04/indicators.csv` passa à ordem de leitura. Os demais CSVs não mudaram.

| Verificação | Resultado observado |
|---|---|
| Primeira suíte completa | 2 falhas e 512 aprovados: contratos antigos de contagem de gráficos, sem falha de cálculo |
| Suíte offline completa, código final | **514 aprovados, 1 excluído**, 131,66 s, código 0 |
| Testes novos em `test_table_presentation.py` | Incluídos na suíte: todos os estados da regra têm símbolo, arquivos sem símbolos, ausente não vira zero |
| Ruff `check` e `format --check` | Aprovados em 88 arquivos de `src tests app.py scripts` |
| `git diff --check` | Sem erros; avisos de fim de linha do Git |
| CSS | Sem cor fora dos tokens, `url(` ou `@import` |
| Chrome headless, 1366 px, memória sintética, código final | R02 (vários departamentos), R04 e R06 percorridos; console sem erros |
| Chrome headless, antes da última correção das barras | Análise docente (indicador e CH Real) em 1366 px e CH Real em 390 px; console sem erros. Essa correção não altera o gráfico de composição |
| Clique real sobre Análise financeira | Atingiu a própria lista de abas; aba selecionada não mudou; 4 itens focáveis, as 4 abas reais |
| Largura de 390 px | Sem estouro horizontal da página; menu rola até o item e o selo |
| PNGs novos | R04 e R01 gerados e conferidos a olho, sem símbolos |

**Não executados:** PostgreSQL sintético, conexão ou teste institucional, download real pelo
navegador, navegação por teclado completa, leitor de tela, Firefox/Safari, avaliação de Talita,
revisão visual humana e homologação. A cobertura de um curso ausente na R06 foi testada na
tabela, não vista no navegador.

**Riscos:** as cores do indicador e o cabeçalho preto são proposta, pois cores semânticas seguem
pendentes (Q-012). O rótulo financeiro depende do `::before`/`::after` da lista de abas do
Streamlit 1.66 e deve ser revisto ao atualizar a versão; como é texto em CSS, não aparece nos
testes de interface. Exibir "em breve" sugere uma entrega que está fora do escopo da PoC. No PNG
da R04, os rótulos longos ficam inclinados, diferentes das barras horizontais da tela. Com
muitas tabelas abertas a página fica longa, mas todas começam recolhidas quando há gráfico.

**A validar:** Matheus decide se o rótulo financeiro aparece para Talita; Matheus e o responsável
institucional revisam cores do indicador e cabeçalho; Talita avalia símbolos, tabelas recolhidas
e gráficos novos. DSI/DBA não têm ação nova neste incremento.

## Aproximação ao design system da PUC-Rio — 04/11/2026

Matheus indicou o site público e `portal_solucoes_puc.html` como o que há de mais próximo
do design system e pediu front-end nessas normas, uso mais intuitivo e gráficos melhores.
Decisão em D-032; roteiro em [INTERFACE_E_GRAFICOS.md](guides/INTERFACE_E_GRAFICOS.md).
Não houve mudança de fórmulas, SQL, fontes de dados, conexão, commit ou publicação.

- **Identidade:** tokens do CSS público e do portal, marca oficial monocromática sem a
  caixa branca, faixa de aviso, navegação em caixa alta e rodapé preto. A paleta anterior
  dos gráficos reprovava no validador; a nova foi aprovada, com aviso de contraste em
  `#E08C07`, compensado por legenda e tabela.
- **Uso:** tela Início com perguntas que abrem a análise já carregada, cada análise só
  com os filtros que usa, recarga ao trocar a unidade, rolagem até os resultados e
  navegação fixa. Cálculo com os filtros ocultos testado contra o formulário inicial.
- **Gráficos:** barras finas, tooltip na identidade, linha-guia com todas as séries,
  rótulos seletivos, legenda no topo e número no lugar de gráfico de uma barra. Em
  composição docente, departamento e quadro passaram a barras horizontais.
- **Desempenho:** PNG e ZIP gerados no clique; especificação dos gráficos reaproveitada
  na mesma execução; Altair importado em segundo plano; marca servida como arquivo
  estático. Interações depois do cálculo levam cerca de 1 s no servidor, contra cerca de
  2,5 s medidos antes do reaproveitamento.

| Verificação | Resultado observado |
|---|---|
| Suíte offline completa, código final | **438 aprovados, 1 excluído**, 504,13 s, código 0 |
| Primeira rodada da interface, antes do ajuste dos contratos | 9 falhas de 70, nenhuma de cálculo: contagem de gráficos (categoria única), recarga automática e ZIP no clique. Testes atualizados, com 25 testes em `test_interface_navigation.py` |
| Ruff `check` e `format --check` | Aprovados em 86 arquivos de `src tests app.py scripts` |
| `git diff --check` | Sem erros; avisos de fim de linha do Git |
| CSS | Sem cor fora dos tokens, `url(` ou `@import` |
| Chrome headless, 1366 px e 390 px, memória sintética | Início, docente, R02, R03, R04, R05, R06 e conferência percorridos; console sem erros; sem estouro horizontal |
| Interação real | Clique nos cartões, rolagem, navegação fixa e tooltips de barra, linha e pilha confirmados |
| Download real | PNG (2,9 s) e ZIP (23,8 s, com a suíte concorrendo) baixados; ZIP com 44 arquivos, 13 PNGs, manifesto e R01; execução coincide nos metadados |

O primeiro cálculo variou muito entre as rodadas, conforme a carga da máquina: as últimas
ficaram entre 14 e 17 s no navegador, incluindo a espera do script de conferência, e
rodadas intermediárias com o mesmo código geraram valores bem maiores. Por isso não se
declara um ganho percentual; o dado comparável é o da instrumentação, em que a geração de
PNG respondia por cerca de 16 s de uma execução de 34 s e deixou de ocorrer no cálculo.

**Lançador:** `run-demo.ps1` foi bloqueado no terminal de Matheus pela política de execução do Windows, que não foi alterada. `run-demo.cmd` passou a aceitar porta opcional (`--memory 8545`); seis entradas inválidas foram recusadas e a interface abriu pela porta 8546, com console sem erros. O comando sem argumentos segue na 8501, ocupada por uma demo anterior.

**Não executados:** PostgreSQL sintético, conexão ou teste institucional, navegação por
teclado, leitor de tela, Firefox/Safari, avaliação de Talita, revisão visual humana e
homologação. O destaque por clique em barra e legenda só tem verificação de contrato,
sem exercício no navegador. Mais de cinco séries repetem cores da paleta.

**Riscos:** a D-032 troca valores da D-021 com base em referência indicada por Matheus,
não em manual aprovado; `#BF6000`, `#7817B1` e `#00A2AC` vêm do site, sem uso declarado
para dados. O `st.html` com script é fixo e não recebe dados. Os seletores CSS dependem
de identificadores internos do Streamlit 1.66 e devem ser revistos ao atualizar a versão.
Matheus e o responsável institucional revisam paleta, marca e componentes; Talita avalia
perguntas, nomes, filtros e leitura. DSI/DBA não têm ação nova neste incremento.

## Reexecução de testes · diretório temporário — 04/11/2026

Matheus apresentou erro `WinError 5` ao reutilizar
`.cache/pytest-feedback-completa-20261104` como `--basetemp`. O traceback mostra
falha na remoção da pasta temporária existente durante a preparação do pytest; não
identifica, por si, falha nos cálculos. O comando histórico foi documentado como
não reutilizável e foi acrescentado abaixo um comando que gera nome novo a cada
execução. A pasta antiga e suas permissões não foram alteradas.

O teste específico citado, `test_bundle_records_provenance_null_columns_and_refuses_overwrite`,
foi executado com `--basetemp` novo gerado por UUID e **passou: 1 teste em 1,45 s**.
A suíte completa não foi repetida neste diagnóstico; o resultado anterior de 410
aprovados corresponde à execução anterior, não ao terminal de Matheus agora.

## Prompt de feedback · revisão final sintética — 04/11/2026

Revisados registros dos Prompts 3, 4a, 4b e 5, os roteiros R01–R06, estados,
filtros, arquivos e feedback. A classificação, antes/depois, impacto e critérios
estão em [REVISAO_FINAL_FEEDBACK.md](guides/REVISAO_FINAL_FEEDBACK.md). Não foi
identificado feedback individual novo de Talita nos registros consultados.

Corrigidos três defeitos concretos: a R05 agora identifica vigências indisponíveis
sem apresentá-las como ausência de evidência ou simultaneidade calculada (versão
`academic-funcoes-v2`); o PNG departamental da R02 usa unidade de contagem no eixo
e metadados; a instalação não editável inclui as seis fontes originais exigidas pelo
gerador de PNG. Os guias indicam a aba e o registro temporário atuais. Nenhuma
fórmula foi alterada, regra inventada ou acesso institucional executado.

| Verificação nesta rodada | Resultado |
|---|---|
| Testes de análises e leitor, após correção R05 | 25 aprovados |
| Análises, fontes simuladas, gráficos e conciliações sintéticas de matrículas/carga | 75 aprovados em 73,42 s |
| Exportações, manifesto, feedback e interface | 6 aprovados em 192,54 s, incluindo pacote e metadados PNG R02 |
| Suíte completa | **410 aprovados e 1 excluído** em 899,97 s, com diretório temporário novo. Tentativas anteriores foram interrompidas para incluir correções ou após longa espera nos testes de interface; a execução final concluiu. |
| Ruff | `check` aprovado e `format --check` aprovado em 84 arquivos de `src tests app.py scripts` |
| Lock e ambiente instalado | `uv lock --check --offline` resolveu 53 pacotes; `uv pip check` confirmou compatibilidade dos 53 pacotes no ambiente existente |
| Instalação limpa offline | Python 3.12.15, extra PostgreSQL, ambiente isolado e não editável: 45 pacotes instalados. Após correção do pacote, seis fontes presentes e PNG gerado no ambiente instalado |
| Identidade e diff | Tema gerado igual aos tokens; marca presente e seis cópias web idênticas aos originais. `git diff --check` sem erros, com avisos de fins de linha do Git. Sem revisão visual humana. |

Comandos principais (sem banco; as variáveis UV foram configuradas somente no
processo com `UV_NO_CONFIG=1`, `UV_NO_ENV_FILE=1`, `UV_OFFLINE=1` e cache local):

**Os caminhos `--basetemp` abaixo registram execuções passadas e não devem ser
reutilizados:** o pytest tenta apagar a pasta indicada quando ela já existe, e o
Windows pode negar essa remoção. Para repetir a suíte no PowerShell, use uma pasta
nova gerada a cada chamada, sem apagar a pasta anterior nem mudar permissões:

```powershell
$vracPytestBase = Join-Path '.cache' ('pytest-manual-' + [guid]::NewGuid().ToString('N'))
.\.venv\Scripts\python.exe -m pytest --basetemp $vracPytestBase -q
```

Os resultados abaixo são históricos; uma nova execução deve ser conferida pelo
próprio resultado apresentado no terminal.

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_academic_analyses.py tests/test_academic_reader.py --basetemp=.cache/pytest-feedback-r05-20261104 -q
.\.venv\Scripts\python.exe -m pytest tests/test_faculty_completion.py tests/test_faculty_monthly.py tests/test_faculty_monthly_charts.py tests/test_academic_analyses.py tests/test_academic_reader.py tests/test_student_reconciliation.py tests/test_workload_reconciliation.py --basetemp=.cache/pytest-feedback-revisao-alvos-20261104 -q
.\.venv\Scripts\python.exe -m pytest tests/test_feedback_exports.py --basetemp=.cache/pytest-feedback-revisao-fluxos-20261104 -q
.\.venv\Scripts\python.exe -m pytest --basetemp=.cache/pytest-feedback-revisao-final-20261104 -q
.\.venv\Scripts\python.exe -m pytest --basetemp=.cache/pytest-feedback-completa-20261104 -q
.\.venv\Scripts\python.exe -m ruff check src tests app.py scripts
.\.venv\Scripts\python.exe -m ruff format --check src tests app.py scripts
.\.tools\uv\uv.exe lock --check --offline
.\.tools\uv\uv.exe pip check --python .venv\Scripts\python.exe
```

Para a instalação isolada, `UV_PROJECT_ENVIRONMENT=.cache/feedback-final-install-v2`,
`UV_PYTHON_INSTALL_DIR=.tools/python` e `UV_PYTHON_DOWNLOADS=never`, além das
opções UV acima; comando:

```powershell
.\.tools\uv\uv.exe sync --locked --offline --no-dev --no-editable --extra postgres
```

O pacote instalado foi usado para gerar PNG sintético e confirmar as
fontes. Para demonstração offline a partir do checkout, usar
`.\scripts\run-demo.cmd --memory`; com a origem já preparada, `.\scripts\run-demo.cmd` seleciona o
PostgreSQL sintético. Nenhum dos lançadores foi iniciado nesta revisão.

Não executados: conferência nesta instância PostgreSQL sintética, testes ou
diagnóstico institucionais, conciliação institucional, avaliação de Talita,
revisão visual humana e publicação. Matheus pode executar a conciliação 4b e
revisar a demonstração; Talita avalia textos, filtros, arquivos e uso. O time e
Matheus definem persistência, retenção, proteção, backup e integração do feedback;
enquanto isso a sessão/CSV são temporários. Matheus e o responsável institucional
avaliam identidade e condições de distribuição das fontes. DSI/DBA/time verificam
fontes, acesso e segurança na etapa final. Os testes sintéticos não validam fontes
ou resultados reais; o teste institucional excluído não foi executado.

## Prompt 5 · reconferência de exportações e feedback — 04/11/2026

O manifesto do ZIP passou a identificar R01 quando seus arquivos estão no pacote,
incluindo situação e referência disponível. A conferência offline com dados
sintéticos em memória comparou tabelas, filtros efetivos e contexto de execução do
pacote gerado pela tela; verificou também snapshot de R01 e metadados de PNG.
Os testes de feedback exercitaram associação à execução, rerun, recálculo e troca
de filtros nas duas telas. O registro permanece somente na sessão, com CSV manual:
persistência, retenção, proteção, backup e integração ao backlog dependem de Q-008.
Texto livre exige revisão; o aviso não impede a inclusão de dados indevidos.
[Roteiro e limites](guides/PROMPT5_VERIFICACOES.md).

Antes da alteração do manifesto, a bateria de feedback, interface e conciliações
selecionadas passou com **75 testes**. Após a alteração, `tests/test_feedback_exports.py`
passou com **6 testes**. A suíte ampla posterior teve pelo menos uma falha durante
lentidão e foi interrompida após paralisação prolongada; não é declarada aprovada.
Uma tentativa adicional em paralelo do teste de interface expirou em 60 segundos.
Repetido isoladamente, após a interrupção da suíte, o teste de feedback docente
com categorias, recálculo e filtros passou: **1 teste em 132,25 s**. A causa da
falha observada na suíte ampla não foi determinada. Ruff e verificação de
formatação passaram nos arquivos Python alterados; `git diff
--check` passou com avisos de conversão de fim de linha do Git. Não foram executadas
conferência PostgreSQL sintética, conexão ou diagnóstico institucionais, revisão de
Talita, homologação visual ou publicação. Resultados sintéticos não validam fontes
reais. A revisão dos arquivos por Talita e a decisão operacional do time continuam
pendentes; DSI/DBA atuam na integração institucional da etapa final.

Comandos offline utilizados (diretórios temporários isolados em `.cache`):

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_feedback_exports.py tests/test_academic_ui.py tests/test_faculty_overview.py tests/test_student_reconciliation.py tests/test_workload_reconciliation.py --basetemp=.cache/pytest-prompt5-revisao-20261104 -q
.\.venv\Scripts\python.exe -m pytest tests/test_feedback_exports.py --basetemp=.cache/pytest-prompt5-fluxos-20261104 -q
.\.venv\Scripts\python.exe -m pytest tests/test_feedback_exports.py::test_faculty_feedback_is_bound_to_each_calculation_and_retained_in_session --basetemp=.cache/pytest-prompt5-categorias-isolado-20261104 -q
.\.venv\Scripts\python.exe -m pytest --basetemp=.cache/pytest-prompt5-final-20261104 -q
```

Para demonstração: `.\scripts\run-demo.cmd`; a origem deve ser confirmada pelo
operador. Não foi iniciada nesta conferência.

## Diagnóstico do comando de testes — 04/11/2026

A mensagem relatada de porta 8501 indisponível corresponde à inicialização do
Streamlit pelo lançador de demonstração; não comprova que o pytest tenha sido
executado naquele terminal. A origem da combinação de saídas não foi determinada.
Nesta sessão, a coleta offline selecionou 406 testes e a suíte executada com
`--basetemp=.cache/pytest-diagnostico-porta-20261104-1639` terminou com
**406 aprovados e 1 excluído**; não iniciou o servidor. Nenhuma alteração de
aplicação ou acesso a banco foi necessária. A disponibilidade da porta 8501 no
terminal de Matheus permanece sem confirmação.

Matheus informou posteriormente que sua execução da suíte terminou com
**406 aprovados e 1 excluído em 167,58 segundos**. Esse resultado não confirma
disponibilidade da porta nem execução de testes de integração ou acesso ao banco.

## Prompt 5 · arquivos e feedback — 04/11/2026

O registro sintético tem quatro categorias, comentário opcional para útil e
obrigatório para os demais, aviso para não inserir informações pessoais ou
acadêmicas e vínculo por identificador de execução. O CSV descarregado é manual,
fica sob responsabilidade de quem o baixar e reúne os registros da sessão; não
há envio, armazenamento durável ou backlog compartilhado. Matheus informou que o
mecanismo de armazenamento ainda não foi definido (Q-008). Encerrar a sessão
descarta os registros não baixados. Texto livre pode conter dados indevidos apesar
do aviso, portanto deve ser revisado antes de encaminhar.

Os CSVs e o manifesto ZIP incluem contexto efetivo e datas disponíveis; o CSV de
conferências usa agora a proteção contra fórmulas comum. PNGs incluem contexto nos
metadados, além das referências visíveis já existentes. O horário de extração na
tela docente não é registrado e aparece como indisponível, sem presumir que seja
igual ao horário de cálculo. A listagem de testes e limites está no
[guia do Prompt 5](guides/PROMPT5_VERIFICACOES.md). Sem acesso ao PostgreSQL ou
origem institucional, sem homologação visual, publicação ou avanço de fase.

Verificações offline: suíte ampla com diretório temporário isolado **405 aprovados,
1 excluído**; após os ajustes finais, testes de feedback/exportações e interface
**14 aprovados**. Ruff nos arquivos Python alterados passou. A primeira tentativa
da suíte usou o diretório temporário padrão, teve erros de permissão e foi
interrompida; a execução isolada concluiu. Sem teste de conexão PostgreSQL ou
institucional e sem revisão humana do fluxo nesta sessão.

## Conexão sintética indisponível na demonstração — 03/11/2026

A tentativa orientada de iniciar a aplicação na porta 8516 recebeu relato de
“acesso negado”; não havia processo ouvindo nessa porta na verificação posterior.
Matheus informou depois que o navegador mostrou `ERR_CONNECTION_REFUSED`: o
serviço não estava ouvindo. Preparado `scripts/run-demo-8516.cmd` para iniciar a
demonstração pelo ambiente do próprio desenvolvedor, sem depender da política de
scripts PowerShell; execução e conexão pela interface ainda precisam de confirmação.
Nenhuma permissão foi alterada.

A aplicação na porta 8515 informou falha ao consultar o PostgreSQL sintético.
Observado um processo `postgres` ouvindo em `127.0.0.1:55432` e o driver
`psycopg` disponível no ambiente da aplicação. Esses indícios não confirmam
identidade do banco, certificado, autenticação ou consulta bem-sucedida. Matheus
executou a verificação de presença: certificado e arquivo de autenticação estão
presentes; a existência não comprova validade ou acesso. Preparado diagnóstico
manual sanitizado `python -m vrac.dev.synthetic_connection_diagnostic --execute`,
que usa a conexão sintética fixa de leitura e não imprime exceções, credenciais,
caminhos nem dados acadêmicos. Matheus executou o comando e informou
`CONEXAO_E_OPCOES_OK`: conexão, identidade sintética e opções foram conferidas no
processo dele; a falha anterior da aplicação na 8515 ainda requer verificação no
contexto em que ela foi iniciada.
Cinco testes offline e Ruff dos arquivos novos passaram; sem `--execute`, o
diagnóstico não conecta. O agente não acessou arquivos privados nem executou a
conexão, alteração de TLS, reinício ou reconstrução.

## Demonstração local em porta alternativa — 03/11/2026

A porta 8501 já tinha um serviço Streamlit com resposta de saúde `ok`; sua
identidade não foi confirmada nem o processo interrompido. Iniciada a demonstração
atual em `127.0.0.1:8515` com `scripts/run-demo.ps1 -Port 8515`; endpoint de saúde
retornou `ok`. Essa verificação não confirma conexão PostgreSQL, conteúdo da
interface ou conciliação de resultados. Nenhum teste de software, consulta a banco,
acesso institucional ou publicação foi realizado nesta operação.

## Prompt 5 · modos de conferência sintéticos — 03/11/2026

Implementado incremento experimental de modos para E01: habilitação explícita,
aprovação ou recusa, execução automática limitada, estados, vínculo de identidade
simulada/análise/filtros/regra/referência e preservação do resultado por sessão.
A E01 consulta somente a origem PostgreSQL sintética, revalidando o snapshot na
mesma transação de leitura; C01–C10 continuam conferências do snapshot. Falha ou
recusa não bloqueia análises básicas. Catálogo E01 versionado; regras institucionais
e limiar não foram habilitados. [Uso, limites e critérios](guides/PROMPT5_VERIFICACOES.md).

Verificações: suíte offline `pytest -m 'not integration'` com **397 aprovados e
1 excluído**, incluindo testes dos modos, mudanças de contexto, rerun, falha,
consulta parametrizada simulada e interface. Ruff check e format passaram em
`src tests app.py scripts` (79 arquivos). A tentativa de `ruff format --check .`
falhou por erro interno do Ruff ao percorrer diretórios com acesso negado; a
verificação nos diretórios de código citados passou. Após acrescentar a asserção
de não aplicabilidade na R01, o teste específico da interface passou (1 teste).
Sem PostgreSQL sintético
nesta revisão: o certificado havia sido registrado como ausente na conferência
anterior e sua disponibilidade não foi reavaliada em diretório privado; o leitor
depende também de arquivo de credencial. Matheus pode conferir com
`.\scripts\run-demo.cmd`, seguindo o guia. Não se acessou base institucional ou
segredos; nenhum resultado sintético valida origem real.

Prompt 5 permanece **parcial**: XLSX/SVG, exportação da E01, feedback associado à
execução/backlog, armazenamento operacional e metadados completos de C01–C10 não
foram implementados neste incremento. Avaliação humana e conferência abrangente
das exportações permanecem pendentes. Q-008/Q-009 registram armazenamento,
retenção e orçamento/limiares; templates não aprovados continuam desabilitados.
A execução PostgreSQL e confirmação humana do Prompt 4b seguem pendentes e afetam
a confiança na carga, sem bloquear o controle experimental. Matheus confere os
dois modos e a 4b; Talita avalia clareza, evidências, limitações e arquivos; DSI e
DBA tratam autenticação, retenção e fontes reais apenas na etapa final. Sem nova
aprovação geral de fórmulas, publicação ou avanço de fase.

## Prompt 4b · carga horária sintética — 03/11/2026

Conferência **offline parcial**, sem execução PostgreSQL pelo agente nem aceite
humano da 4b. O aceite da 4a permanece preservado. Corrigidos estado e total quando
havia parcela nula, bloqueio de unidades em branco/política ausente e avisos sobre
categoria atual, unidades e limitações das alocações. Referência SQL independente e
auditoria de cardinalidade preparadas para execução explícita por Matheus no mesmo
snapshot. [Regras, evidências e comando](guides/PROMPT4B_CARGA.md).

Rodada offline: **105 testes passaram** (carga, análises, leitores, interface,
hierarquia e workflows); após ampliar testes de falha por fonte, **27 passaram**
nos arquivos de carga e leitor. Ruff check e formatação passaram. A conferência
SQLite não comprova PostgreSQL; auditoria da instância e confirmação de Matheus
permanecem pendentes. Talita revisa clareza e uso; DSI/DBA tratam origem e integração
institucionais na etapa final. Sem Prompt 5, publicação ou acesso institucional.

Após acrescentar verificações de gráfico/CSV/ZIP e invalidação do semestre da carga,
**35 testes passaram** nos arquivos de carga, leitor e interface. A auditoria SQL
de cardinalidade não foi executada em PostgreSQL nesta sessão. Após a atualização
da versão de cálculo para `academic-carga-v2`, **21 testes de carga passaram**.

## Aceite de Matheus · 4a concluída — 03/11/2026

Matheus confirmou nesta conversa: **“tudo validado por mim e conciliado”**.
Registrados o aceite e a conciliação da **4a no escopo sintético**. A pendência de
confirmação por Matheus fica encerrada; **4b, carga horária, é o próximo incremento**,
sem implementação iniciada nesta atualização documental.

Evidência: declaração humana posterior à entrega abaixo. O agente não executou
nova leitura PostgreSQL nem inspecionou relatório adicional. Os números/testes
anteriores conservam sua identificação offline; não se atribui a confirmação a
uma saída específica da rotina nem se declara conciliação institucional, aceite
de Talita ou homologação visual institucional.

Somente documentação atualizada: estado, plano, contexto, decisões, próximos passos,
guia R06, catálogo, mapa, guias e índice. Sem testes de aplicação/banco nesta
atualização; verificação por `git diff --check`. Permanecem os limites conhecidos
de Centro, bolsas e cadastro, sem impedir a sequência sintética. Talita revê uso;
DSI/DBA tratam integração institucional na etapa final. Os blocos abaixo registram
a execução anterior pelo agente, antes desta confirmação.

## Prompt 4a · matrículas — 03/11/2026

**Parcela offline conferida; leitura/conciliação PostgreSQL pendente de execução
pelo desenvolvedor.** [Registro verificável da R06](guides/PROMPT4A_MATRICULAS.md)
com regras, filtros em tabela, conciliação, arquivos, comandos e responsáveis.
Mudanças locais anteriores preservadas; sem avanço para carga horária ou publicação.

Corrigido o detalhe de formados por código: FR/TD de um curso não se propaga a
linhas MT/MC de outro; o mínimo é obtido no recorte do respectivo curso, como na
seleção individual. Total recalculado sem somar cursos. Na variação com base zero
e atual ausente, a situação passa a Ausência de dado. Versão R06
`academic-matriculas-v2`. Acrescentados avisos de ingresso desconhecido, formação
pelo cadastro e projeção de bolsas por departamento sem vigência temporal.

Preparada rotina explícita `python -m vrac.dev.student_reconciliation --execute`:
reutiliza leitor e conta sintéticos, TLS/validação e uma transação REPEATABLE READ
para produção e referência SQL independente; registra total/curso, esperado,
obtido, diferença, filtros, fonte, hashes e snapshot. Não executada nesta sessão;
não houve leitura de segredos, partida/recriação de cluster ou recarga de dados.

Conciliação offline da fixture pública: **38 cenários, 2.612 comparações, 2.553
Confere e 59 Ausente em ambas, sem divergência**, por SQL independente em SQLite
em memória. Isso não comprova leitura PostgreSQL. Artefato completo em
`.cache/pyt-4a-reference/test_fixture_all_individual_an0/conciliacao-offline.json`;
o comando consolidado do guia gera outra cópia no seu `--basetemp`.

| Verificação final do incremento 4a | Resultado efetivamente observado |
|---|---|
| Rodada pertinente: 11 arquivos de testes de R06, leitores, UI, hierarquia e contratos | **128 aprovados**, código 0, em **143,66 s**; comando completo no guia |
| Ajuste final da gravação do CSV da rotina manual no Windows | Gravação em bytes evita CR duplicado; teste confere BOM UTF-8, linhas, ausência e proteção contra fórmulas |
| Reexecução do arquivo de referência após esse ajuste e inclusão do teste de CSV | **11 aprovados**, código 0, em **27,76 s**; `--basetemp=.cache/pyt-4a-csv-final`. A rodada de 11 arquivos não foi repetida após esse ajuste específico |
| Ruff | `ruff check src tests` aprovado; `ruff format --check src tests`: **73 arquivos já formatados** |
| Whitespace | `git diff --check` aprovado; avisos CRLF/LF não são falhas |
| PostgreSQL e instituição | Não executados; rotina apenas preparada e testada offline, inclusive compartilhamento de conexão e falhas sanitizadas |

Rodada intermediária: 55 testes passaram e um novo teste falhou por import ausente;
import corrigido, arquivo de referência reexecutado com **9 testes aprovados**.
Os dois testes novos de tela R06 passaram na rodada intermediária. A rodada
inicial menor teve 37 aprovados. Nenhuma dessas rodadas é teste PostgreSQL.

**Pendências:** Matheus executa a leitura/conciliação na base existente; o registro
anterior de certificado ausente não foi reavaliado. Talita revisa clareza e uso;
Centro permanece não informado na origem PG sem relação explícita. Bolsas por
departamento não reconstituem vigência/transferências; formados do cadastro não
representam todo o histórico. DSI/DBA e time tratam integração/fontes/acesso
institucionais somente na etapa final. Sem nova aprovação geral de fórmulas.

Os blocos seguintes preservam o histórico das tarefas anteriores.

## Interface docente conforme as capturas — 03/11/2026

Implementado o complemento solicitado por Matheus na mesma fase docente sintética.
A aba **Análise docente** reúne cartão de quantidade, barras verticais por
Departamento/Quadro, barras horizontais por Categoria Funcional, lista geral,
detalhe de CH Real e os dois gráficos mensais de ativos. Cores e fontes vêm dos
tokens locais; nomes e valores das capturas não foram copiados para a demonstração.
A referência de Horas Reais continua sendo a fonte dedicada no maior semestre por
matrícula. Não há equivalência presumida de quadros para o indicador de carga.

Centro precede e restringe Departamento nas duas entradas. Todos os departamentos
recorta somente o centro selecionado; seleções incompatíveis são retiradas.
Mudanças de filtros invalidam os resultados e arquivos da respectiva consulta.
As entradas mantêm estados independentes e podem exibir resultados simultaneamente.
Recalcular após falha do histórico remove sua versão anterior e preserva a composição.
Intervalo inválido bloqueia somente o histórico. A memória oferece todos os semestres
da fixture acadêmica; os filtros do cadastro atual não redefinem a população histórica.

Os meses conservam pessoas distintas, zeros observados e ausências como valores
separados. O total mensal é independente dos quadros; as pilhas podem se sobrepor.
Contagens mensais não são somadas para obter pessoas no semestre. Mantido o calendário
janeiro–julho/agosto–dezembro. Tabelas, CSV e PNG usam os mesmos resultados; a entrada
por período continua oferecendo o ZIP. O cartão/quadro R01 conta matrículas distintas;
departamento/categoria mantêm a contagem de linhas com matrícula documentada.

**Lacuna específica:** o contrato público do PostgreSQL sintético não fornece a
relação de centros; exibe Centro não informado. A memória usa dois centros
explicitamente fictícios. D-030/Q-013 registram a decisão e a pendência em
[DECISIONS](DECISIONS.md). Nenhuma relação institucional foi inferida.

Arquivos desta tarefa e roteiro para Talita no
[complemento do guia docente](guides/PROMPT3_DOCENTES.md), incluindo os módulos
`faculty_presentation.py`, `organisation_ui.py`, `department_hierarchy.py`, as
adaptações de UI/leitura/gráficos/histórico, seis novos arquivos de teste e as
regressões em `test_ui.py` e `test_faculty_completion.py`. Mudanças locais
preexistentes foram preservadas. Contexto, plano, decisões e este estado atualizados.

### Verificações desta tarefa

| Execução | Resultado efetivamente observado |
|---|---|
| Verificações focadas dos incrementos | Testes analíticos mensais, dados/PNG/Altair, detalhes docentes e hierarquia/leitores/UI executados offline pelos agentes; resultados aprovados nas rodadas focadas |
| Rodada integral `scripts/check.cmd` | Lock offline e Ruff aprovados; **343 testes passaram, 3 falharam e 1 de integração foi excluído**, em 472,75 s. Não declarada como suíte integral aprovada |
| Causa das três falhas | Duas preparações de saída fictícia falharam porque o argumento absoluto Windows em `PYTEST_ADDOPTS` perdeu as barras, gerando caminho duplicado e longo; uma execução AppTest excedeu o limite antigo de 20 s |
| Correções de verificação | Comando passou a usar caminho relativo curto em `.cache`; AppTest R01 alinhado ao limite de 60 s dos demais fluxos. Nenhum controle de segurança foi alterado. Dois testes de saída privada também passaram isoladamente (3,08 s) |
| Reexecução de arquivos e telas | **23 testes passaram**, código 0, em 259,63 s: sete de saída privada, treze de UI e três da página docente, incluindo os três casos que haviam falhado. Suíte integral não repetida após essa reexecução |
| Ruff e whitespace finais | `ruff check .`, `ruff format --check src tests` e `git diff --check` aprovados; os avisos CRLF/LF não são erros |
| PNG e materiais de marca | Prancha oficial e dois PNGs mensais sintéticos inspecionados. Corrigida apresentação fracionária no eixo de pessoas; rótulos de mês/semestre e valores preservados |
| Navegador | Prévia explícita em memória iniciada em `127.0.0.1:8517`; Computer Use bloqueou a inspeção por não conseguir verificar a URL no Windows. Não se contornou o bloqueio por outro mecanismo |

Rodadas intermediárias também encontraram mocks antigos da API departamental,
asserções que presumiam gráfico semestral/Altair sem camadas e um seletor de
histórico limitado aos períodos da fixture de registros brutos. Foram corrigidos
sem mudar regras institucionais ou usar valores das capturas como expectativas.
A primeira tentativa integral esbarrou ainda na permissão da pasta temporária
padrão do Windows; não foram alteradas suas permissões.

Comandos para executar a demonstração sem banco e conferir o projeto:

```powershell
.\scripts\run-demo.cmd --memory
.\scripts\check.cmd
```

Reexecução que evita o problema local de caminho/permissão, sem alterar a aplicação:

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_private_output.py tests/test_ui.py tests/test_faculty_page.py --basetemp=.cache/pyt-docentes-final -q -p no:cacheprovider --tb=short
```

**Não executados:** conexão ou conferência na instância PostgreSQL, banco institucional,
teste de integração excluído, hover/responsividade/download manual no navegador,
autenticação, deploy ou homologação visual/funcional. Não houve commit, push,
publicação, alteração de TLS, acesso a credenciais ou avanço para outra fase.
Matheus/Talita revisam uso, filtros e exportações; Matheus e o responsável pela
identidade visual revisam a apresentação; a relação de centros requer fonte explícita.
DSI/DBA/time conferem fontes, permissões, TLS e acesso institucional na etapa final.
Não se pede nova aprovação geral das fórmulas já documentadas.

**Artefatos temporários:** o argumento Windows incorreto gerou duas pastas locais
não rastreadas, com os nomes abaixo, contendo somente fixtures dos testes. A revisão
automática rejeitou a remoção recursiva por política de execução; as pastas foram
preservadas e não fazem parte dos arquivos de entrega:

- `UsersmatheusacciolyDocumentsGitHubrelatorios-automatizados_VRAC.cachepytest-docentes-final-20261103/`
- `UsersmatheusacciolyDocumentsGitHubrelatorios-automatizados_VRAC.cachepytest-docentes-final-20261103-b/`

O conteúdo seguinte preserva o histórico anterior.

Atualizado em 03/11/2026 (D-028: base sintética durante o desenvolvimento; conexão real somente na etapa final e deploy). **Seis roteiros acadêmicos implementados sobre dados sintéticos, com gráficos, tabelas, conferências e exportações.**
**Conexão e inventário institucionais: NÃO VALIDADOS.** SQL Server confirmado por Matheus.
Fontes físicas e aceite funcional da aplicação continuam pendentes; as fórmulas
documentadas não exigem nova validação analítica. Fases 3/4a/4b executáveis na base
sintética; fase 5 parcialmente implementada; fases 6/7 institucionais não iniciadas.
Fase 0 e ferramentas do Prompt 1 preparadas. Conteúdo do guia original preservado;
`AGENTS.md` atualizado com a exigência de branding institucional.

## Prompt 3 · Fechamento docente sintético — 03/11/2026

**Implementado e conferido offline; exploração visual dos gráficos no navegador
pendente.** Mudanças preexistentes do Prompt 2 preservadas. Matriz das lacunas,
arquivos deste incremento, definições, comandos e roteiro para Talita em
[PROMPT3_DOCENTES.md](guides/PROMPT3_DOCENTES.md). Não houve avanço aos outros
prompts, commit, push, deploy ou publicação.

- R01: distribuição por departamento, quadro e categoria, lista e CSV nas duas
  entradas da aplicação; seleção individual no formulário de roteiros. Total e
  quadro contam matrículas distintas; categoria/departamento contam linhas com
  matrícula, conforme visuais documentados. Horas preservam máximo por vínculo;
  valor, nulo, falta de registro e fonte indisponível são identificados na lista.
- R02: tabela e gráfico geral/QP por departamento, sem alterar o denominador
  geral de cada recorte. QP não selecionado não vira zero; classificação ausente
  impede participação conclusiva. Não somar departamentos sobrepostos.
- R03: pessoas distintas na união de competências, sem soma mensal; total em
  gráfico próprio e barras empilhadas por quadro, explicitamente sobrepostas.
  Cobertura menor que 7/5 meses agora produz Parcial. Fórmulas preservadas.
- Apresentação: Altair direto no projeto/lock, com largura do contêiner, hover e
  destaque local de séries/barras; tokens/fontes locais. Mesmas tabelas calculadas
  alimentam gráficos e arquivos. Matplotlib mantém PNG; R04/R05 reaproveitados,
  R06 sem alteração de cálculo ou apresentação. D-029 registra a escolha.
- Estado: origem/modo/falha global retiram objetos das abas; recarga e filtros
  retiram resultados/downloads até nova geração. Seleções R01 fora do domínio
  são limpas ao trocar departamento. Categoria só histórica gera vazio na R01
  sem bloquear outros roteiros. Horas indisponíveis afetam só seu detalhe R01.

| Verificação executada | Resultado |
|---|---|
| `scripts/check.cmd` — rodada final | Código 0; **320 testes passaram, 1 de integração excluído**, 93,97 s; rede e drivers bloqueados pela fixture offline |
| Lock offline, Ruff check e Ruff format | Aprovados; 53 pacotes resolvidos, 90 arquivos formatados conforme verificação, Altair mantido em 6.3.0 |
| Novos testes e regressões docentes | Unidades por visual, duplicidades, múltiplos vínculos, comparação departamental, QP/denominadores, julho, competências faltantes, sobreposição, dados dos gráficos, fonte opcional, parâmetros vinculados, invalidação e CSV/ZIP |
| PNG e exportações | Regressões offline de geração; dados de gráficos conferidos contra tabelas e expectativas sintéticas pequenas. Sem download manual no navegador |
| Prancha oficial e tokens | README/guidelines/tokens lidos; renderização local da prancha conferida. Sem homologação visual |
| Navegador local | Prévia explícita em memória na porta 8516; página inicial observada estreita e maximizada. Tentativa de geração interrompida pelo Computer Use: política de URLs ainda não suportada neste navegador Windows |

Rodadas intermediárias identificaram um timeout na importação inicial (Altair
passou a ser importado somente ao gerar), nome incorreto do componente na
asserção AppTest (corrigido para `vega_lite_chart`) e conexão fictícia antiga sem
`transaction()` (objeto atualizado para o isolamento por fonte). A última suíte
completa acima passou; esses erros não foram ocultados ou tratados como sucesso.
O primeiro lock fora do ambiente de cache do projeto falhou por permissão/cache;
o lock foi gerado e conferido offline com `.cache/uv`, conforme os scripts existentes.

**Não executados:** conexão/conferência PostgreSQL; conexão, diagnóstico, inventário
ou SQL Server; teste de integração excluído; hover, seleção de séries e responsividade
dos gráficos no navegador; abertura manual dos downloads; autenticação, homologação
visual/funcional ou publicação. Não se recriou cluster/carga/views nem se alterou TLS.
AppTest e especificações Altair aprovadas não comprovam comportamento visual real.

QP configurável, unidades comparáveis e atos administrativos seguem simulações;
valores do filtro salvo de quadro continuam lacuna específica de conciliação com
o painel. Resultados sintéticos não validam fontes institucionais. Matheus deve
revisar o incremento e repetir a exploração visual; Talita avalia consulta e
exportação; responsável institucional revisa identidade visual. DBA/DSI/time
conferem fontes, leitura, TLS e acesso na etapa final. Sem nova aprovação geral
das fórmulas documentadas, conforme D-022/D-027/D-028.

## Relatório de bordo para comunicação assíncrona — 03/11/2026

Consolidado no chat um relatório para copiar no Notion, com entregas sintéticas,
trabalho em revisão, próximos passos, datas de planejamento, responsáveis e riscos.
Fontes: contexto, plano, decisões, guias, histórico deste estado e leitura do
projeto no Todoist. A consulta confirmou **11 tarefas abertas em quatro seções**;
datas são metas de trabalho, não comprovação de execução ou prazo institucional.
Nenhuma tarefa foi alterada e nenhum conteúdo foi publicado no Notion.

O mapa lógico/catálogo tem alterações locais preexistentes em revisão; não foi
declarada conclusão do Prompt 2 nem validação dessas alterações nesta tarefa.
Os seis roteiros seguem como entrega sintética registrada; fase 5 parcial.
D-022/D-027/D-028 prevalecem sobre trechos históricos: sem nova aprovação geral
das fórmulas; conexão real somente na etapa final; autenticação com o time.

Arquivo alterado nesta tarefa: somente `docs/STATUS.md`, preservando as mudanças
anteriores. Sem novo comando de aplicação; comandos existentes no guia de uso.
Verificação documental: `git diff --check -- docs/STATUS.md`. Testes de software,
bancos, execução da aplicação, revisão visual e deploy não repetidos. Resultados
de 304 testes em 02/11 e 97 em 03/11 são registros históricos, não novas execuções.

Sem novo bloqueio para desenvolvimento sintético. Permanecem a revisão de uso por
Talita, revisão visual por Matheus/responsável institucional e, na etapa final,
fontes/escopo de leitura pelo DBA e acesso/TLS/autenticação pelo time/DSI. Integrar
dados reais no final pode revelar lacunas e afetar as metas de 12–13/11. Não houve
avanço de implementação, conexão institucional, commit, push ou publicação.

## Prompt 2 — mapa lógico/sintético concluído — 03/11/2026

**Concluído no escopo solicitado, com conferência por código, receita e testes
offline.** [Mapa R01–R06](operations/SYNTHETIC_SOURCE_MAP.md) e
[catálogo](ANALYSIS_CATALOG.md) vinculam cada entrada às projeções/consultas,
contratos e testes existentes, com granularidade, chaves/deduplicação, relações,
tipos/nulabilidade, unidades, temporalidade, filtros e limitações. Restrições DDL,
observações da receita e convenções analíticas estão identificadas separadamente.
Nenhuma observação da receita é apresentada como evidência do PostgreSQL instalado.

`config/analyses.yaml` passou a `phase2-synthetic-map-v5`, com
`synthetic_status: implemented_offline_verified` e referência ao mapa por família.
Campos de fonte/seleção/validação **institucionais** permanecem `null`/`pending`.
Não foram preenchidos com nomes sintéticos ou promovidos a aprovação. QP,
unidades comparáveis e atos administrativos permanecem simulações explícitas.
O catálogo e a CLI descrevem os executores já existentes, sem tratar contratos
de planejamento anteriores como ausência das análises. `phase3_blockers` aceita
modo explícito: sintético sem dependência institucional; padrão real preserva
bloqueios. Teste cobre essa separação e rejeição de modo inválido.

**Conferência PostgreSQL não executada:** primeira tentativa parou antes da conexão
por Psycopg ausente; dependência existente no lock instalada offline (Psycopg e
Psycopg binary 3.3.6). Nova tentativa pelo leitor fixo de leitura, TLS `verify-full`,
identificou arquivo de certificado local ausente. Não houve leitura de registros,
verificação de chaves/cardinalidade na instância, fallback, início/recriação de
cluster, instalação de views/carga ou alteração de TLS. Configurações e credenciais
privadas/institucionais não foram abertas nem impressas; o driver usa o mecanismo
de conexão sintética já preparado. A classificação auxiliar imprimiu somente
categorias fixas de erro.

**Observado offline na receita, semente 20261030:** 24 pessoas/25 vínculos, 905 linhas
de histórico docente, 150 linhas de carga, 42 alocações, 60 eventos de função,
120 matrículas cadastrais, 408 situações acadêmicas (407 pares matrícula/período)
e 354 bolsas (132 pares). Relações necessárias entre histórico/centro, carga/cadastro,
planejamento/carga e funções/cadastro/distribuição não multiplicam nem perdem linhas
na receita avaliada. Isso não demonstra PK/FK/UQ, conteúdo instalado ou cobertura
institucional. Suplemento de 15 atos e política foram conferidos por receita/DDL,
sem instalação ou consulta. Mapeamentos detalhados e relatório permaneceram locais
em `.cache/prompt2-map/`, ignorados por Git/Docker; nenhuma cópia de nomes internos
novos foi incorporada ao mapa versionável.

| Comando/verificação desta tarefa | Resultado |
|---|---|
| `.tools/uv/uv.exe sync --locked --offline --extra postgres --extra sqlserver` com cache/Python locais e configuração externa desativada | Código 0; adicionou somente os dois pacotes Psycopg já travados; lock inalterado; sem rede |
| `.venv/Scripts/python.exe .cache/prompt2-map/check_mapping.py` | Sem relatório PG: primeira tentativa sem driver; segunda interrompida na conexão por certificado ausente |
| `.venv/Scripts/python.exe .cache/prompt2-map/connection_status.py` | Código 0; classificador fixo `OperationalError`, certificado/arquivo ausente; sem erro bruto |
| `.venv/Scripts/python.exe .cache/prompt2-map/profile_fixture.py` | Código 0; avalia `build(20261030)` da receita local, sem banco; relatório agregado `fixture-profile.json` local |
| `.\scripts\check.cmd` | Lock offline, Ruff e formatação aprovados; **306 passaram, 1 integração institucional excluída**, 56,84 s |
| `.venv/Scripts/python.exe -m vrac.analyses` | Código 0; três famílias, nove variantes documentais e seis roteiros; estados institucionais separados do sintético; nenhuma conexão |
| `.venv/Scripts/python.exe -m pytest tests/test_analysis_catalog.py tests/test_workflows.py tests/test_semantic_baseline.py -q` após ajustes finais no YAML | **64 passaram**, código 0; separação sintético/institucional e integridade das variantes preservadas |
| Ruff nos cinco arquivos Python alterados | Código 0; lint e formatação aprovados após ajuste final da CLI |
| `.venv/Scripts/python.exe .cache/prompt2-map/check_docs.py` | Código 0; **100 links locais, nenhuma falha**, incluindo âncoras do mapa e compatibilidade do catálogo |
| `git diff --check` e `git check-ignore` dos auxiliares locais | Sem erro de whitespace; script e relatório detalhado confirmados ignorados |

O primeiro `check.cmd` interrompeu por formatação da assinatura de `phase3_blockers`;
`ruff format src/vrac/analyses/workflows.py` corrigiu e a execução acima passou.
Revisão de links locais identificou uma âncora histórica removida do catálogo;
âncora de compatibilidade restaurada para preservar o acesso à seção vigente.
Um comando auxiliar de classificação teve erro de sintaxe por aspas PowerShell;
foi substituído pelo script local, sem acesso adicional ou mudança na aplicação.

**Arquivos desta tarefa:** novo `docs/operations/SYNTHETIC_SOURCE_MAP.md`;
`docs/ANALYSIS_CATALOG.md`, `config/analyses.yaml`,
`src/vrac/analyses/{catalog,workflows,__main__}.py`,
`tests/test_analysis_catalog.py`, `tests/test_workflows.py`,
`docs/{PLAN,PROJECT_CONTEXT,PROXIMOS_PASSOS,README,STATUS}.md` e
`docs/operations/{SANITIZED_DATA_DICTIONARY,SYNTHETIC_POSTGRES}.md`. Alterações locais que já existiam
foram preservadas; demais arquivos modificados anteriormente não são desta tarefa.
Sem alteração de SQL, cálculos, telas, exportações, dependências declaradas ou lock.

**Reutilização pelo Prompt 3:** mapa por entrada/fonte, R01 (`compute_overview`),
leitores `load_faculty_source`/`load_academic_source`, SQL fixo, contratos, fixtures
e testes existentes. Não precisa executar Prompt 1 real nem reaprovar fórmulas.
Prompt 3 não iniciado; sem commit, push ou publicação.

**Lacunas/riscos:** certificado local ausente impede somente conferência viva agora;
unicidade da receita não é restrição do banco; duplicação de cadastro/carga poderia
multiplicar views; bolsa/departamento não tem vigência na junção. Permanecem filtro
salvo R01, QP institucional, unidades institucionais, evidências administrativas reais,
aluno único, equivalências, compartilhamento/classificação e processo seletivo,
com efeito específico registrado no mapa. Atualização por fonte não disponível.

**Não executados:** leitura/conciliação PostgreSQL, integração real, inventário,
consultas/escrita institucionais, inspeção de configuração privada, revisão visual,
homologação com Talita/identidade visual, instalação de dados, deploy/publicação.
No próximo incremento sintético solicitado, Matheus poderá recuperar a fixture pelo
procedimento existente e repetir leitura/conferência com conta de leitura e TLS.
Somente na etapa final Matheus/DBA mapearão fontes, chaves, tipos, unidades, cobertura
e permissões institucionais; DSI/time integrarão acesso/autenticação. Talita poderá
avaliar o uso da aplicação; nenhuma reunião ou nova aprovação geral de fórmulas
é necessária para concluir este Prompt 2.

## Escopo e Todoist atualizados — banco real somente no final — 03/11/2026

**Diretriz registrada (D-028):** Matheus esclareceu que trabalha com o PostgreSQL
sintético existente. Conexão, diagnóstico, inventário, mapa físico e conferência
institucionais foram reservados à etapa final do projeto e deploy. Não solicitar
configuração/execução real agora nem tratar esse retorno como bloqueio dos
incrementos sintéticos. A preparação offline do Prompt 1 permanece disponível;
sua execução real foi adiada, sem conclusão ou validação presumida.

**Executado no planejamento:** atualizado e relido o
[projeto no Todoist](https://app.todoist.com/app/project/6hvgC82GJR7Fgc9R),
com descrição do projeto, quatro seções e 11 tarefas ajustadas. Diagnóstico e
inventário real transferidos de 03/11 para **12/11**, na seção final, após preparar
a versão/guia e antes da integração/conferência institucional e deploy. Prompt 2
passa ao mapa lógico/sintético sem depender desse inventário; Prompts 3–5 e feedback
usam a base sintética. A tarefa geral de deploy inclui completar mapa físico,
leitura e conferência institucionais nessa etapa. Demais datas, responsáveis,
prioridades e IDs preservados; nenhuma tarefa criada, removida ou concluída.
Releitura confirmou 11 tarefas abertas, sem paginação restante, descrições e datas
compatíveis com as alterações e quatro seções atualizadas. Nenhuma mensagem ou
comentário foi enviado a terceiros; somente planejamento sanitizado no projeto
pessoal, não compartilhado.

**Documentação alterada nesta atualização:** `README.md`, `docs/README.md`,
`docs/PROJECT_CONTEXT.md`, `docs/PLAN.md`, `docs/PROXIMOS_PASSOS.md`,
`docs/DECISIONS.md`, este estado, `docs/operations/CONFIGURAR_KAPPA.md`,
`docs/operations/DATABASE_DISCOVERY.md` e
`docs/operations/SANITIZED_DATA_DICTIONARY.md`. Guias institucionais sinalizados
como procedimentos futuros; instrução de aguardar retorno real agora substituída.
Alterações locais anteriores preservadas; nenhum código ou consulta alterado.

**Verificações:** comparação/releitura do conector e revisão documental;
`git diff --check` aprovado. Sem novos comandos de aplicação. Testes de software,
conexão sintética/real, diagnóstico/inventário, instalação e deploy não executados
nesta atualização de escopo. Os 97 testes do registro anterior são evidência
histórica, não uma nova execução.

**Pendente/riscos:** desenvolver os próximos incrementos somente quando
solicitados; fontes e resultados institucionais continuam não validados.
A integração concentrada no final pode revelar lacunas de mapeamento, tipos,
cobertura ou acesso, sem garantia de absorção nas datas de trabalho. Na etapa
final, Matheus executará/revisará o material real; DBA confirmará escopo/somente
leitura e DSI/time tratarão acesso, driver, TLS e autenticação. Nada disso é
requisito novo para o desenvolvimento sintético atual. Não se exige ação ou nova
validação de fórmulas por Talita nesta atualização. Sem conexão, leitura privada,
avanço de implementação, commit, push ou publicação.

## Prompt 1 — roteiro conferido offline — 03/11/2026 (registro anterior)

**Encaminhamento de execução imediata substituído pela D-028 acima; executar o
roteiro institucional somente na etapa final e deploy.** As verificações offline
abaixo permanecem como evidência da preparação realizada.

**Preparado:** revisão das ferramentas existentes, exemplos públicos, SQL fixo e
lançadores; roteiro em ordem, códigos de saída, interpretação de resultados e
modelo de retorno sanitizado em
[CONFIGURAR_KAPPA.md](operations/CONFIGURAR_KAPPA.md#4-roteiro-operacional-do-prompt-1--03112026).
O [dicionário sanitizado](operations/SANITIZED_DATA_DICTIONARY.md) foi alinhado ao
SQL Server já confirmado e à D-022, sem exigir nova validação das fórmulas.
Nenhum defeito concreto encontrado nas ferramentas; nenhum código, dependência
ou consulta foi alterado. Mudanças locais anteriores em plano/contexto/estado
preservadas. Arquivos desta tarefa: este estado e os dois guias vinculados.

**Executado offline:**

- `.\scripts\diagnose-db.cmd --help`, `.\scripts\inventory-db.cmd --help` e
  `.\.venv\Scripts\python.exe -m vrac.db --help`: códigos `0`, sem configuração
  ou conexão. Conferidos argumentos `--config`, `--output-dir` e `--execute`.
- Versões por metadados locais: Python 3.12.15 de 64 bits, SQLAlchemy 2.1.6,
  pyodbc 5.3.0 e pytest 9.1.1 disponíveis. Consulta local `pyodbc.drivers()`:
  driver legado `SQL Server` e `ODBC Driver 18 for SQL Server` instalados.
  Não comprova driver institucional escolhido, conectividade ou TLS do destino.
  A primeira tentativa auxiliar de listar versões teve erro de sintaxe no comando;
  foi corrigida, com nova execução de código `0`. Sem instalação/reinstalação.
- `.\.venv\Scripts\python.exe -m pytest tests/test_db_cli.py tests/test_db_config.py tests/test_db_connection.py tests/test_db_inventory.py tests/test_private_output.py -q --basetemp .cache/pytest-prompt1-20261103`:
  **97 passaram**, código `0`. Rede e conexões nativas bloqueadas pela fixture
  offline; somente mocks, DBAPI fictícia e arquivos temporários sintéticos.
- Comando de dependências do roteiro executado literalmente, código `0`;
  revisão do diff e `git diff --check` sem erros de whitespace.

**Pendente:** Matheus completar sua cópia privada externa `dbconfig.toml` e
executar manualmente diagnóstico, interpretar a saída e só então inventariar.
Os comandos reais estão no roteiro e não foram executados pelo agente.
Continuam sem evidência de preenchimento: porta TCP, lista nominal dos schemas
autorizados, autenticação, driver escolhido e confirmação administrativa de
somente leitura/escopo. Obter somente detalhes ainda ausentes com DBA/DSI, sem
reabrir a investigação do destino ou pedir credenciais no chat.

Riscos concretos: driver instalado não comprova TLS/rede/autenticação; inventário
tecnicamente válido ainda tem cobertura `unknown`; truncamento pode fragmentar
chaves. Não ampliar escopo ou reduzir proteções para completar lacunas.
Matheus revisará saídas apenas localmente e entregará o retorno sanitizado;
DBA confirma somente leitura e escopo; DSI trata eventual falha específica de
driver/rede/certificado. Nenhuma ação nova de Talita é exigida neste Prompt 1.

**Não executados:** configuração real, diagnóstico/inventário institucionais,
integração real, consultas de qualidade, escrita, suíte completa da aplicação,
instalação, deploy ou publicação. Nenhuma saída privada institucional foi lida.
Conexão e inventário continuam **NÃO VALIDADOS**; Prompt 1 **não concluído**,
aguardando retorno sanitizado. Sem avanço ao Prompt 2, commit ou push.

## Revisão operacional das tarefas por prompt — 02/11/2026

Matheus corrigiu o foco do planejamento: executar os prompts existentes, evitar
muitas reuniões e amarras institucionais e tratar encaminhamentos externos ao
longo do trabalho. Informou que já possui o ambiente de deploy e que autenticação
e assuntos relacionados ficam com o time de desenvolvimento.

O [projeto no Todoist](https://app.todoist.com/app/project/6hvgC82GJR7Fgc9R)
foi reorganizado de **25 para 11 tarefas operacionais**, em quatro seções:
Prompts 1–2/dados, Prompts 3–4/análises, Prompt 5 e feedback/finalização e
Prompt 7/entrega. Onze tarefas existentes foram reaproveitadas e atualizadas;
14 tarefas redundantes de coordenação/implementação atribuída ao time foram
removidas, sem marcá-las como trabalho concluído. Nenhuma tarefa nova foi criada.

Cada tarefa tem link direto ao prompt do guia, indicação do que já está pronto,
trabalho restante, resultado esperado e sequência técnica. As referências são os
Prompts 1 (linha 155), 2 (175), 3 (196), 4 (216), 5 (239), 7 (283) e feedback (305)
de `docs/references/Guia_Desenvolvimento_VRAC_Codex.md`. Prompt 0 já concluído;
Prompt 6 é responsabilidade do time de desenvolvimento e ficou registrado no
contexto, sem tarefa de implementação para Matheus.

Reuniões por etapa e provisionamento de novo ambiente deixaram a lista de execução.
Feedback pontual e conferência do fluxo foram incorporados à finalização, sem nova
aprovação geral das fórmulas documentadas. A disponibilidade do ambiente foi informada
por Matheus, não testada nesta sessão. Segurança e acesso continuam necessários ao
uso real; sua entrega cabe ao time e não bloqueia o avanço sintético ou a preparação.
O [deploy](https://app.todoist.com/app/task/6hvgCWGWmrJ2r9M2) continua em uma tarefa
geral em 12/11; conferência final em 13/11. Meta pessoal 13/11, reserva 14–15/11,
sem deadline institucional.

Arquivos atualizados: `docs/PROJECT_CONTEXT.md`, `docs/PLAN.md` e `docs/STATUS.md`.
Verificações: releitura das tarefas no conector para conferir contagem, referências,
datas e remoção de dependências antigas. Nenhum teste de software, banco, acesso,
infraestrutura ou deploy foi executado; não há novos comandos de execução.
Permanecem como verificações futuras a leitura institucional pelo operador, a
integração de acesso entregue pelo time e a conferência funcional da versão.
Não houve implementação, avanço de fase, commit, publicação ou mensagem a terceiros.

## Planejamento inicial de conclusão no Todoist — 02/11/2026 (histórico)

**Substituído pela revisão operacional acima.** O registro abaixo preserva a
organização inicial; não deve ser usado como checklist atual.

Matheus solicitou organizar as tarefas restantes e concluir o projeto no máximo
na semana seguinte, sem deadline institucional confirmado. Foi criado o projeto
[VRAC · Análises acadêmicas](https://app.todoist.com/app/project/6hvgC82GJR7Fgc9R),
dentro de **trabalho ep/puc**, com **25 tarefas abertas** em cinco seções:
escopo/dependências, integração institucional, acesso/operação seguros,
revisões/qualidade e entrega/deploy. Cada tarefa tem prioridade, data de trabalho,
critério de conclusão e, quando aplicável, dependências com links entre tarefas.

As datas de 03 a 13/11/2026 são metas pessoais de planejamento, sem uso do campo
de deadline: entrega principal em **sexta-feira, 13/11**, com **14–15/11 como
reserva**. A conclusão integral depende de respostas e homologações externas;
o prazo não comprova disponibilidade de fontes, infraestrutura ou aprovações.

O trabalho sintético já implementado foi registrado no contexto do projeto,
sem recriar tarefas para desenvolver os seis roteiros. O planejamento contempla:

- Matheus encaminhar acessos, fontes e agendas; DBA confirmar escopo e somente
  leitura; DSI definir identidade, autorização, ambiente, segredos e operação.
- Operador executar diagnóstico/inventário fora da sessão do agente, liberar
  somente material sanitizado e conferir a integração em ambiente autorizado.
- Mapear fontes e implementar o leitor analítico institucional: o adaptador SQL
  Server existente atende descoberta, não a leitura institucional dos roteiros.
- Resolver somente lacunas concretas de QP, unidades de carga, evidência
  administrativa e equivalências quando necessárias. D-022 continua dispensando
  nova aprovação das fórmulas documentadas.
- Rever uso com Talita, identidade visual com Matheus e responsável institucional,
  segurança com DSI/DBA, arquivos exportados, desempenho e regressão técnica.
- Reconciliar a documentação histórica, decidir tratamento mínimo de feedback e
  retenção, preparar guia/operação e registrar o aceite da entrega.

Conforme solicitado, o deploy ficou em uma única tarefa geral:
[Planejar e realizar o deploy do projeto](https://app.todoist.com/app/task/6hvgCWGWmrJ2r9M2),
prevista para 12/11, sem presumir tecnologia ou procedimento. A tarefa depende de
segurança, regressão e passagem de operação e exige liberação de publicação.
Piloto e fechamento estão previstos para 13/11; pendências devem manter responsável,
impacto e próxima ação, sem declarar conclusão por prazo.

Verificações desta tarefa: criação e releitura pelo conector do Todoist confirmaram
25 tarefas e cinco seções; datas, prioridades e dependências foram conferidas,
sem ciclos ou dependência planejada após a tarefa correspondente. Somente
planejamento sanitizado foi enviado ao projeto pessoal, não compartilhado.
Nenhuma mensagem foi enviada a Talita/DSI/DBA e nenhuma credencial, dado acadêmico,
nome físico de fonte ou endereço interno foi transferido ao Todoist.

Arquivo alterado no repositório: `docs/STATUS.md`. Não há novo comando de execução
da aplicação; os comandos existentes continuam nos guias. Testes de software,
banco institucional/sintético, instalação, revisão visual e implantação não foram
executados neste planejamento. Os 304 testes registrados abaixo são evidência da
tarefa anterior, não nova execução. Nenhuma fase foi implementada, commit criado
ou aplicação publicada nesta tarefa.

## Consolidação para commit local — 02/11/2026

Matheus solicitou o commit das alterações pendentes. O conjunto reúne os roteiros
R01–R06, conexão e ferramentas do PostgreSQL sintético, gráficos, exportações,
ajustes visuais já registrados, testes e documentação. Nenhuma mudança funcional
adicional foi introduzida nesta tarefa; somente este registro foi atualizado.

Verificações repetidas antes do commit: Ruff e formatação aprovados; suíte offline
com `--basetemp .cache/pytest-precommit-20261102`: **304 passaram, 1 integração
institucional excluída**. `git diff --check` aprovado. Exclusões conferidas para
documentação semântica interna, mapeamentos, receitas `.local.py`, caches, carga SQL,
bancos e exportações geradas. Credenciais e arquivos do cluster ficam fora do Git.

Comandos de verificação: `.\.venv\Scripts\python.exe -m ruff check .`,
`.\.venv\Scripts\python.exe -m ruff format --check .` e
`.\.venv\Scripts\python.exe -m pytest -m 'not integration' -q --basetemp .cache/pytest-precommit-20261102`.
Não repetidos testes com PostgreSQL ou SQL Server, conferência visual, instalação
ou implantação; o pedido atual é exclusivamente consolidar o trabalho em commit.
Nenhum serviço foi reiniciado e nenhum push ou publicação foi solicitado.

Sem novos riscos ou bloqueios para o commit local. Permanecem os limites e as
pendências institucionais descritos abaixo para Matheus/DSI/DBA/Talita, sem nova
exigência de validação das fórmulas documentadas e sem avanço de fase nesta tarefa.

## Seis roteiros acadêmicos na base sintética — 30/10/2026

Matheus solicitou implementar todas as análises documentadas e gerar os dados
fictícios necessários para avançar a aplicação (D-027). A autorização amplia o
escopo anterior da D-026, que era somente composição docente. O modo real continua
bloqueado; nenhum dado institucional foi extraído ou consultado.

| Roteiro | Entrega sintética |
|---|---|
| R01 | Composição do cadastro atual preservada, com resumo, gráfico, lista e CSVs; integra o pacote completo. Resultados antigos são removidos se o conteúdo do cadastro mudar |
| R02 | Geral e grupo QP configurável, classificação ausente, demais e participação; denominador preservado. O grupo é simulação explícita, não definição institucional |
| R03 | Presença semestral por pessoa, séries por quadro, detalhe mensal e cobertura; identidade opaca, lotação histórica, lotes/exclusões e calendário janeiro–julho reproduzidos |
| R04 | Cargas oficiais por vínculo/semestre, contratada, distribuições, semáforo literal e alocações separadas; diferença/razão somente em unidades sintéticas declaradas; zeros/nulos preservados |
| R05 | Dupla função, registros de função e comprovações administrativas separados; vigências e sobreposições de papéis distintos, sem inferir por gratificação e sem valores financeiros |
| R06 | Quatro séries acadêmicas por período/curso: MT/MC, bolsistas elegíveis, FR/TD e ingresso com a exceção documentada; variação sem percentual na base zero, ausência sem zero fictício |

A aba **Análises por período** permite carregar o snapshot e executar um roteiro
ou os seis em conjunto, para um departamento ou todos. Oferece filtros em tabela,
avisos, gráficos com fontes/cores dos tokens institucionais, tabelas equivalentes,
CSV por tabela, PNG por gráfico e ZIP completo com manifesto JSON. As saídas
identificam demonstração, filtros, unidades, fonte, versão do cálculo, horário e
hash do snapshot. CSV preserva precisão numérica e protege fórmulas, inclusive
prefixos após espaços. Dez conferências programadas descrevem qualidade/cobertura
sem decisões de pessoal. Resultados são removidos ao mudar filtros ou atualizar
dados; falha na origem não aciona memória.

Preparação da base: sete novas views analíticas e duas tabelas suplementares
para convenções dimensionais e **15 atos/vigências totalmente fictícios**, com
casos administrativos/não administrativos e papéis sucessivos/simultâneos. A carga
original de 13 fontes, 406 colunas e 3.909 registros foi preservada. O script é
repetível sem duplicar atos. As unidades da simulação não comprovam a dimensão
institucional de Horas Reais. QP continua sem definição institucional; a seleção
de quadros é exibida e exportada como exemplo configurável.

Arquivos desta tarefa:

- `src/vrac/analyses/academic_data.py`, `academic_fixture.py`, `academic.py`,
  `academic_quality.py`, `academic_export.py`: entradas tipadas, cenários em memória,
  cálculos puros, conferências fechadas e exportações.
- `src/vrac/academic_ui.py`, `ui.py`, `charts.py`, `demo_data.py`,
  `db/synthetic_postgres.py`: interface dos roteiros, filtros/snapshot, gráficos e
  leitor. Savepoints isolam indisponibilidade de fontes independentes; inclusive
  falha no cadastro docente não bloqueia histórico ou fontes acadêmicas.
- `src/vrac/analyses/export.py`: proteção adicional contra fórmulas e precisão
  numérica preservada nos CSVs existentes; `analyses/__main__.py` diferencia o
  catálogo institucional da demonstração já executável.
- Nove arquivos `sql/synthetic_demo/academic_*.sql` na lista fechada do leitor,
  sempre com parâmetros vinculados e limite de saída. A conta continua de leitura
  com TLS `verify-full`; não há SQL arbitrário na interface.
- `tests/test_academic_analyses.py`, `test_academic_ui.py`, `test_academic_reader.py`:
  cálculos, gráfico/ZIP, fluxos de tela e falhas independentes.
- `.gitignore`/`.dockerignore` e documentação: README, contexto, plano, catálogo,
  arquitetura, decisões, próximos passos, índice, documentação SQL, guia PostgreSQL,
  este estado e novo `docs/guides/ANALISES_SINTETICAS.md`.
- `scripts/prepare-academic-analyses.local.py` e o SQL de preparação em `.cache/`
  permanecem locais/ignorados por conterem mapeamento interno. Nenhum commit ou
  push solicitado; alterações anteriores preservadas.

Verificações executadas:

- Ruff e formatação aprovados. Suíte offline em
  `.cache/pytest-all-analyses-delivery`: **304 passaram, 1 integração institucional
  excluída**. Testes cobrem deduplicação, múltiplos vínculos/lotes/bolsas, calendário,
  ingresso futuro, dupla diplomação, FR/TD sem HF, zero/nulo/ausência, base zero,
  vigências, grupos incompletos, parâmetros, precisão, proteção de células,
  snapshot, filtros, erro sem fallback e falha isolada de fontes.
- Integração explícita com PostgreSQL sintético pela conta de leitura e Streamlit
  AppTest: seis roteiros em conjunto, filtros e limpeza de resultados, departamento
  vazio, métricas, gráficos e botões de exportação passaram. As quatro séries de
  todos os seis semestres coincidiram com consultas SQL de referência independentes;
  o total de Horas Reais coincidiu com a fonte dedicada.
- Pacote demonstrativo em `.cache/synthetic-postgres/vrac-analises-demonstracao.zip`:
  **36 arquivos — 27 CSVs, 7 PNGs, manifesto e instruções**. PNGs das séries de
  alunos e funções renderizados e inspecionados, com texto e identificação visíveis.
- Instância do projeto na porta 8501 reiniciada para carregar os novos roteiros;
  `/_stcore/health` retornou HTTP 200. Aplicação e PostgreSQL permanecem iniciados.
- `git diff --check` e exclusões locais conferidos. Sem nova dependência ou serviço.

Comandos na instalação já preparada:

```powershell
.\.venv\Scripts\python.exe -m vrac.dev.postgres_runtime start
.\.venv\Scripts\python.exe scripts/prepare-academic-analyses.local.py
.\scripts\run-demo.cmd
.\.venv\Scripts\python.exe -m pytest -m 'not integration' -q --basetemp .cache/pytest-all-analyses-delivery
```

Orientações para Talita no [guia de uso](guides/ANALISES_SINTETICAS.md). Não executados:
SQL Server/KAPPA, conciliação com registros institucionais, autenticação institucional,
homologação de segurança/visual/usabilidade, publicação ou implantação. Fase 5
permanece parcial: feedback persistido e aprovações operacionais não foram criados.

Riscos/limites específicos: QP institucional, equivalências de curso, unidade real
de carga e comprovação administrativa institucional não foram inventados. Nas
simulações, convenções e evidências são explicitamente fictícias. Campos ausentes
continuam ausentes; fontes opcionais indisponíveis afetam somente suas métricas.
O catálogo institucional mantém estados históricos pendentes sem bloquear a
demonstração. Não há bloqueio para uso local sintético; Matheus/Talita podem avaliar
o fluxo e pedir ajustes concretos. DSI/DBA ainda precisam prover fontes físicas,
conta/escopos, autenticação e infraestrutura antes do acesso real. Não é necessária
uma nova rodada de aprovação das fórmulas já documentadas (D-022).

## Fase 3 — composição docente (R01 e geral da R02) — 30/10/2026

A pedido de Matheus, com escopo escolhido por ele (somente composição docente) e
origem PostgreSQL sintética. Implementação iniciada após a outra sessão concluir a
conexão da D-025; suas alterações foram preservadas.

| Arquivo | Alteração |
|---|---|
| `src/vrac/analyses/faculty_overview.py` | Cálculo puro da R01: contagem distinta de matrículas (cartão/quadro), contagem de linhas por categoria, Horas Reais do semestre mais recente por matrícula (A-M-009/010), semáforo literal A-CC-007 com comparação sem diferenciar maiúsculas, filtros fechados, estados vazio/filtro vazio, avisos e texto descritivo |
| `src/vrac/analyses/faculty_overview_fixture.py` | Cenários em memória: pessoa com dois vínculos, quadro ausente, horas zero/nulas/sem registro, quadro reconhecido e não reconhecido pelo semáforo, departamento vazio |
| `sql/synthetic_demo/faculty_register.sql`, `faculty_real_hours.sql` | Consultas revisadas com departamento vinculado; CPF sai do banco somente como hash opaco para o aviso de múltiplos vínculos |
| `src/vrac/db/synthetic_postgres.py`, `src/vrac/demo_data.py` | Duas consultas novas na lista fechada; mesmo snapshot e conferência de identidade sintética; sem fallback para memória |
| `src/vrac/analyses/export.py` | CSV de resumo e de lista de conferência com identificação DEMONSTRAÇÃO, filtros, origem, unidade, avisos e proteção contra fórmulas |
| `src/vrac/charts.py` | Barras Matplotlib de série única em azul, fontes locais, sem legenda, tabela equivalente ao lado |
| `src/vrac/ui.py`, `src/vrac/branding.py` | Aba "Situação geral do departamento" antes dos registros de demonstração; cálculo só por ação explícita; resultado removido ao mudar filtro ou departamento |
| `tests/test_faculty_overview.py`, `tests/test_postgres_demo_reader.py`, `tests/test_ui.py` | Fidelidade às regras, bordas do semáforo, zero/nulo/ausente, agregações dos visuais, filtros, exportação, parâmetros vinculados, CPF não exposto, tela; testes de tela passam a localizar widgets por chave |

Lacunas registradas apenas no resultado afetado: (1) QP sem regra documentada — geral
calculado; QP, demais e participação bloqueados; (2) valores do filtro salvo de quadro
da página não constam do inventário — todos os quadros exibidos, com aviso; (3) os
quadros sintéticos `PROF PRINCIPAL/HORISTA/SUPLEMENTAR` não correspondem aos nomes do
semáforo (`PRINCIPAL`, `COMPLEMENTAR TEMPO INTEGRAL/PARCIAL`) e recebem "Sem regra
definida", reproduzindo o painel sem equivalência presumida; (4) seletores de Status
CH, centro, carga semanal e tipo de vínculo da página não foram reproduzidos nesta entrega.

Verificações: Ruff e formatação aprovados; suíte offline com `--basetemp` da sessão:
**280 passaram, 2 falharam (ACL NTFS em `test_private_output.py`, mesmas falhas de
ambiente já registradas), 1 integração excluída**. Execução real contra o PostgreSQL
sintético local pela conta de leitura: SINT-A 9, SINT-B 8, SINT-C 8 matrículas e
SINT-VAZIO sem resultado numérico. Capturas da tela nos modos PostgreSQL e memória
(servidor temporário 8517, encerrado). O servidor da porta 8501 não foi alterado e
precisa ser reiniciado para exibir a nova aba.

Não executados: SQL Server/KAPPA, conciliação com o painel real, avaliação de Talita,
homologação visual. Matrículas (4a) e carga horária (4b) não iniciadas.

## Aplicação conectada ao PostgreSQL sintético — 30/10/2026

Por solicitação de Matheus (D-025), a demonstração Streamlit consulta a base
`vrac_sintetico` em `127.0.0.1:55432` para carregar filtros, registros docentes e
alocações por turma. A instância em <http://127.0.0.1:8501> foi reiniciada com essa
origem explícita e seu endpoint de saúde retornou HTTP 200. O banco e a aplicação
permanecem iniciados localmente. Nenhum acesso institucional foi realizado.

Alterações desta tarefa:

- `src/vrac/db/synthetic_postgres.py`: conexão fixa à fixture com Psycopg, conta
  de leitura, TLS `verify-full`, timeouts, identidade sintética conferida e
  snapshot consistente. Consultas em lista fechada, com filtros vinculados e
  limite de 5.000 linhas por tabela.
- `sql/synthetic_demo/`: cinco consultas genéricas de identificação, filtros e
  registros. O mapeamento interno está em quatro views da base sintética, preparado
  por `scripts/connect-synthetic-app.local.py` e `03-app-views.sql`, locais e ignorados.
- `src/vrac/demo_data.py`, `settings.py` e `synthetic.py`: escolha explícita entre
  memória e PostgreSQL, opções vindas da fonte, origem e horário de consulta no
  resultado. `VRAC_DEMO_SOURCE` é a terceira variável pública de configuração.
- `src/vrac/ui.py`: origem PostgreSQL identificada na tela e na tabela de filtros;
  falhas removem resultados anteriores, sem fallback. Estado vazio por tabela e
  por recorte. Vagas preenchidas não são rotuladas como alunos/matrículas únicas;
  a unidade das horas do modelo não é presumida.
- `pyproject.toml`/`uv.lock`: extra opcional `postgres`, Psycopg e componente binário
  fixados em 3.3.6. `scripts/bootstrap.cmd/.ps1` aceitam a opção PostgreSQL;
  `scripts/run-demo.cmd/.ps1` iniciam essa origem por padrão. Memória permanece
  disponível por `--memory` ou `-Source memory`, sem ativação por erro de conexão.
- Testes do leitor em `tests/test_postgres_demo_reader.py`; testes de tela,
  configuração e proteção offline ampliados em `tests/test_ui.py`,
  `tests/test_foundation.py` e `tests/conftest.py`.
- `.gitignore`, `.dockerignore`, exemplo de configuração, README, guia da prévia,
  guia PostgreSQL, documentação SQL, contexto, plano, próximos passos, decisões e
  este estado atualizados. Alterações anteriores de branding e interface preservadas.

Verificações executadas: Ruff e formatação aprovados; suíte offline com
`--basetemp .cache/pytest-connected-postgres-final`: **243 passaram, 1 integração
institucional excluída**. O bloqueio offline inclui agora o driver PostgreSQL nativo.
Testes cobrem identidade da base/conta/TLS, parâmetros, filtros inválidos, limites,
zero/nulo, recorte vazio, tabela vazia, erro sanitizado, remoção de resultados
anteriores e ausência de fallback.

Teste explícito contra a base sintética com o leitor e Streamlit AppTest passou:
quatro departamentos e seis semestres provenientes do PostgreSQL; `SINT-A / 2026.2`
exibiu **46 linhas docentes e 2 alocações**; troca de filtro removeu a prévia;
`SINT-B` preservou horas ausentes e `SINT-VAZIO` mostrou ausência sem total zero.
Conta de leitura e consultas fixas usadas em todo esse fluxo. SQL de projeção
instalado somente no cluster sintético desta entrega. Exclusões locais e
`git diff --check` conferidos.

Comandos (base e projeções desta instalação já preparadas):

```powershell
.\scripts\bootstrap.cmd --postgres
.\.venv\Scripts\python.exe -m vrac.dev.postgres_runtime start
.\.venv\Scripts\python.exe scripts/connect-synthetic-app.local.py
.\scripts\run-demo.cmd
```

Instruções e alternativa sem PostgreSQL no
[guia de execução](operations/SYNTHETIC_POSTGRES.md). Testes institucionais,
homologação visual/funcional por Talita, novas análises, gráficos e exportações
não foram executados ou implementados nesta tarefa. Não houve avanço automático
das fases analíticas, commit, push ou publicação.

Limites: a prévia preserva linhas mensais/lotes e vínculos; não é contagem de
docentes distintos. Horas Reais semestrais por vínculo reaparecem nas linhas
mensais e não podem ser somadas. Currículo e chave do grupo de compartilhamento
ficam ausentes porque a fonte consultada não os fornece; nenhuma chave foi
inventada. A demonstração depende do cluster local e do certificado/credenciais
gerados fora do workspace. Sem bloqueios para uso sintético local; Matheus pode
seguir com a primeira análise solicitada. Nenhuma revalidação analítica foi
solicitada a Talita; pendências de acesso institucional da DSI/DBA permanecem
separadas e não bloqueiam esta demonstração.

## PostgreSQL sintético para desenvolvimento — 30/10/2026

A pedido de Matheus (D-023), gerada e carregada uma base exclusivamente sintética
com as 13 fontes listadas a partir da documentação semântica acadêmica: **406 colunas,
3.909 registros**, semente `20261030`, seis semestres entre 2024.1 e 2026.2,
24 pessoas docentes com 25 vínculos e 120 matrículas acadêmicas. Existe ainda uma
tabela de identificação sintética com versão e semente. Nenhum registro real foi
extraído e nenhuma conexão institucional foi executada.

PostgreSQL portátil **18.6**, obtido da EDB indicada pelo site oficial do PostgreSQL,
executando em `127.0.0.1:55432`; banco/esquema `vrac_sintetico`. Arquivo de origem e
SHA-256 registrados em `.tools/postgres/download.json` (ignorado). Conta de consulta
`vrac_sintetico_reader` com `SELECT`, sem escrita/criação; conexão conferida com TLS
e `verify-full`. Credenciais aleatórias, certificado e cluster ficam fora do
workspace, em diretório temporário restrito criado exclusivamente para esta base.
Não foi instalado serviço do Windows. O cluster permanece iniciado após os testes.

Arquivos desta tarefa: `src/vrac/dev/__init__.py`,
`src/vrac/dev/semantic_postgres.py`, `src/vrac/dev/postgres_runtime.py`,
`tests/test_synthetic_postgres.py`, `.gitignore`, `.dockerignore`,
`docs/operations/SYNTHETIC_POSTGRES.md`, índice, contexto, plano, próximos passos,
decisões e este estado. Receita `scripts/synthetic-postgres.local.py` e pacote
`.cache/synthetic-postgres/bundle-v1/` contêm metadados internos e foram mantidos
locais, ignorados por Git/Docker. Alterações anteriores de interface/branding e
documentação foram preservadas.

Verificações executadas:

- Ruff e formatação aprovados; suíte offline: **225 passaram, 1 integração
  institucional excluída**, incluindo 14 testes do novo gerador/executor.
- Duas gerações com a mesma semente produziram SQL idêntico; outra semente mudou
  os valores previstos. Nomes e tipos são extraídos do documento, sem DDL físico
  presumido ou execução de DAX.
- Banco carregado e comparado ao manifesto: contagens das 13 fontes e 406 colunas
  coincidem. Relações dos cenários, duplicidade, múltiplos lotes e zero/nulo conferidos.
- Conexão da conta de leitura e permissões conferidas. Reinício do cluster e nova
  execução do comando de início passaram, preservando os registros.
- Tentativas de repetir a carga sobre o esquema existente e de carregar no banco
  local `postgres` foram recusadas; contagens preservadas e nenhum esquema criado
  nesse outro banco. Corrigida a comparação de loopback para usar `host(inet)`;
  o cast textual inclui máscara de rede. Corrigida também a espera por pipes
  herdados por processos do servidor no Windows.
- `git diff --check`; exclusões da receita, SQL e manifesto conferidas.

Comandos na raiz do projeto:

```powershell
.\.venv\Scripts\python.exe scripts/synthetic-postgres.local.py
.\.venv\Scripts\python.exe -m vrac.dev.postgres_runtime start
.\.venv\Scripts\python.exe -m vrac.dev.postgres_runtime stop
.\.venv\Scripts\python.exe -m pytest -m 'not integration' --basetemp .cache/pytest-postgres-complete -q
```

O pacote inicial já existe: para regenerar, escolher saída nova com `--output`,
conforme o [guia de execução](operations/SYNTHETIC_POSTGRES.md). Não executados
integração institucional, conexão da tela Streamlit a PostgreSQL, homologação
funcional/visual ou publicação. A base é a preparação solicitada para os próximos
incrementos; fases analíticas não foram iniciadas automaticamente.

Limites: colunas periféricas e cálculos não reproduzidos ficam `NULL`, listados no
manifesto; não são zero. RLS, Power Query, DAX e auxiliares não foram integralmente
convertidos. Não há chaves institucionais presumidas. O diretório temporário depende
da retenção local do Windows e pode ser recriado a partir da carga. Nenhuma nova
validação de regras foi solicitada a Talita. Matheus poderá usar a base no próximo
incremento; pendências de DSI/DBA para uso institucional permanecem separadas e não
bloqueiam o desenvolvimento sintético. Sem commit, push ou publicação.

## Base dos cálculos — 30/10/2026

Matheus orientou reproduzir os dashboards existentes com base na documentação já
disponível, sem outro processo de validação das regras. Decisão registrada como
D-022 e refletida no contexto, plano, catálogo e próximos passos. Exigências
históricas de reaprovação analítica ficam substituídas por essa orientação.
Nenhum cálculo, estado de contrato ou controle de acesso foi alterado.

Verificação documental: `git diff --check`. Suíte de aplicação e testes de banco
não executados nesta tarefa, que altera somente documentação. Nenhum comando de
execução novo. Sem avanço de fase ou publicação. Risco técnico remanescente:
lacunas concretas na reprodução e no mapeamento físico devem ser registradas por
resultado. Matheus/DSI/DBA mantêm as pendências de configuração e acesso seguro;
não há nova validação de fórmulas solicitada a Talita.

## Layout institucional da demonstração — 30/10/2026

Matheus relatou a tela sem logo, sem fontes e só com azul. Causa: o servidor aberto
na porta 8501 fora iniciado em 27/10, antes do branding, e não recarrega código
(`fileWatcherType none`). Com autorização dele, encerrados os processos antigos das
portas 8501 (27/10) e 8515 (28/10) e iniciada a demo atual por `run-demo.cmd` na 8501.

A pedido de Matheus, a tela ficou mais institucional com os recursos já no repositório:
- **D-021:** amarelo `#F1BA2A` e cinza `#869597` pelo hex impresso, escolha de Matheus,
  pendente de revisão institucional. Acrescentados a `tokens.toml`, ao tema
  (`yellowColor`, `grayColor`, cores categóricas de gráficos) e aos READMEs de branding.
- `src/vrac/ui.py`: cabeçalho com assinatura colorida, sobretítulo "PUC-Rio · VRAC",
  título "Análises acadêmicas" em Literata azul e faixa azul/ciano/amarela; blocos
  com contorno cinza e borda superior azul; rodapé com o nome da instituição.
- `src/vrac/branding.py`: estilos em um template único preenchido só pelos tokens;
  títulos de seção com marca amarela; aviso de demonstração em amarelo; erros com
  borda preta. Texto pequeno continua preto (azul e cinza não têm contraste suficiente).
  A faixa tricolor é composição de layout, não elemento de marca.

Ajuste posterior no mesmo dia: Matheus apontou baixa visibilidade do preto sobre o azul
no botão principal. Texto do botão passou a branco em negrito (APCA ~Lc 70 contra ~Lc 37
do preto; a razão WCAG 2 favorece o preto, mas subestima esse caso). Azul inalterado.

Fundo da página: Matheus escolheu `#F5F5F0` (D-024, fora da prancha oficial). Token
`colors.background` e `backgroundColor` do tema; cabeçalho com assinatura, avisos e
blocos em branco com contorno cinza. O corpo das tabelas usa o fundo do tema.

Verificações: Ruff e formatação aprovados; suíte offline com `--basetemp` da sessão:
**209 passaram, 2 falharam (ACL NTFS em `test_private_output.py`, mesmas falhas de
ambiente já registradas acima), 1 integração excluída**. Capturas via Chrome headless
em `127.0.0.1:8501` nos estados inicial e com dados. Demo atualizada permanece em
execução na 8501. Não houve homologação visual nem avaliação de Talita.

## Melhoria de layout da demonstração — 30/10/2026

A pedido de Matheus, reorganizada a tela sintética sem alterar dados, regras, filtros
ou estados. Nenhuma fase avançou; o tema continua aplicado e com revisão pendente.

- `src/vrac/ui.py`: cabeçalho com assinatura e título lado a lado; filtros e botão
  na mesma linha dentro de um bloco "Análises disponíveis"; resultados em bloco
  próprio com abas para as duas tabelas e contagem de **linhas** (não docentes únicos).
  Nulos exibidos como "ausente", distintos de zero (antes o Streamlit mostrava "None",
  contrariando a legenda "célula vazia"). Números com vírgula decimal, alinhados à direita.
- `src/vrac/branding.py`: CSS só com azul/ciano/preto dos tokens — faixa azul no topo,
  avisos com contorno azul (antes sem contraste com o fundo), títulos de seção azuis
  (o seletor anterior era sobreposto pelo tema) e abas com sublinhado ciano.
- `assets/branding/tokens.toml`: largura de exibição do logo 240 → 200 (valor de
  layout, não tamanho mínimo oficial; o arquivo original não foi alterado).
- `scripts/sync-branding.py` e `.streamlit/config.toml`: `toolbarMode = "minimal"`,
  removendo o botão "Deploy" do Streamlit.
- `tests/test_ui.py`: novo teste de "ausente" distinto de zero nas duas tabelas.

Verificações: Ruff e formatação aprovados; suíte offline com `--basetemp` no
diretório temporário da sessão: **209 passaram, 2 falharam, 1 integração excluída**.
As 2 falhas (`test_private_output.py`, ACL NTFS) ocorrem igualmente sem estas
alterações (conferido com `git stash`) e decorrem do sandbox do agente bloquear o
diretório temporário padrão; Matheus deve repetir `.\scripts\check.cmd` localmente.
Capturas locais via Chrome headless em `127.0.0.1:8517` (estado inicial e com dados);
serviço encerrado. Não houve revisão de Talita nem homologação visual institucional.

## Consolidação para commit local — 29/10/2026

A pedido de Matheus, reunidas as alterações pendentes: contratos dos seis roteiros,
aplicação dos materiais de branding, modelo KAPPA sem credenciais e documentação de
configuração/próximos passos. Materiais internos explicitamente ignorados permanecem
fora do versionamento. As alterações anteriores foram preservadas.
Extensões AI, PDF, PNG, JPG e TTF marcadas como binárias em `.gitattributes` para
preservar os recursos originais, sem conversão de finais de linha ou diff textual.

Verificações repetidas: `.\scripts\check.cmd` concluiu com código 0; **210 testes
passaram e 1 integração foi excluída**, com lock offline, Ruff e formatação aprovados.
Tema gerado comparado aos tokens e seis fontes web comparadas byte a byte aos
originais. `git diff --check` sem erros de whitespace. Não executados conexão real,
inventário, homologação funcional/visual ou implantação. Porta, schemas nominais,
autenticação, driver e revisão de somente leitura dependem de Matheus/DBA/DSI;
regras e referência docente continuam dependendo de Talita e fonte. Nenhuma fase
foi avançada e nenhum push ou publicação foi solicitado nesta tarefa.

## Registro das informações de conexão — 28/10/2026

Complemento documental: criado `docs/PROXIMOS_PASSOS.md` a pedido de Matheus, com
prioridades, responsáveis, perguntas para Talita, caso de referência e condições
para o Prompt 3. Link adicionado ao índice `docs/README.md`. Verificados links
locais e `git diff --check`; sem alteração executável, a suíte não foi repetida.
Nenhuma conexão, aprovação, avanço de fase, publicação, commit ou push realizados.

Complemento solicitado por Matheus: criado `config/database.kappa.example.toml`,
modelo sem credenciais com servidor, banco e confirmação de SQL Server preenchidos.
Os campos pendentes estão numerados; timeouts e limites usam os padrões do código,
sem expor ajustes desnecessários. `docs/operations/CONFIGURAR_KAPPA.md` explica
cópia externa, autenticação, os cinco campos de configuração, dados a pedir ao DBA/DSI
e o comando de diagnóstico. O roteiro técnico aponta para esse caminho simplificado.
O índice `docs/README.md` também oferece acesso direto ao novo guia.
Nenhuma configuração privada foi criada ou lida, nem houve conexão. O modelo segue
intencionalmente incompleto até receber porta, schemas, driver e autenticação e
completar a confirmação de escopo; a autorização declarada foi preservada.

Verificações deste complemento: sintaxe TOML e compatibilidade com `DatabaseConfig`
usando apenas substituições sintéticas em memória; bloqueio do modelo incompleto;
`git diff --check`. Não repetida a suíte de aplicação por não haver alteração de
código executável. Testes reais permanecem reservados ao operador. Sem commit ou push.

Matheus solicitou atualizar a documentação com SQL Server KAPPA, endereço informado
`139.82.9.6`, banco `PUC_OLAP` e criação de seu usuário. Declarou que os schemas
necessários à aplicação estão autorizados, mas ainda não dispõe de porta TCP nem
dos nomes exatos dos schemas. Esses itens foram registrados como detalhes técnicos
pendentes, sem desconsiderar a autorização declarada e sem presumir `dbo` ou porta.
Método de autenticação, driver e revisão administrativa de somente leitura seguem
pendentes. O login de banco não equivale ao mecanismo de acesso futuro da usuária.

Atualizados `operations/DATABASE_DISCOVERY.md`, `operations/DSI_REQUESTS.md`,
`PROJECT_CONTEXT.md`, `PLAN.md`, `DECISIONS.md` e este estado. O exemplo
`config/database.example.toml` permanece genérico e nenhuma configuração real foi
criada ou lida. Alterações anteriores preservadas; nenhuma mudança de código ou fase.

Verificação documental: `git diff --check`, sem erros de whitespace. Suíte offline
não repetida por se tratar apenas de documentação. Não executados diagnóstico,
inventário, conexão real, testes de banco, commit ou push. Os comandos de execução
pelo operador continuam no roteiro; a configuração exige porta e schemas explícitos
antes de executar. Matheus/DBA/DSI devem completar esses valores e confirmar
autenticação, driver, TLS e privilégios. As regras analíticas ainda dependem de Talita
e dos responsáveis pelas fontes; nenhum aceite foi inferido desta atualização.

## Aplicação dos materiais de identidade visual — 28/10/2026

A pedido de Matheus, integrados os materiais adicionados a `assets/branding/` à
demonstração existente. Nenhuma regra analítica, fonte real ou fase foi liberada.

| Arquivos | Alteração |
|---|---|
| `assets/branding/tokens.toml`, `src/vrac/branding.py` | Centralização de logo, cores, fontes e estilos |
| `scripts/sync-branding.py`, `.streamlit/config.toml` | Geração de tema nativo Streamlit e caminhos locais de fontes |
| `static/branding/*.ttf` | Seis cópias byte a byte das fontes originais, somente recursos públicos |
| `src/vrac/ui.py` | Assinatura horizontal original, tipografia, título e indicação de revisão pendente |
| `pyproject.toml` | Inclusão dos tokens e logo usados pelo módulo no wheel |
| READMEs de branding e projeto, arquitetura, contexto, plano, decisões e estado | Origem, aplicação, comandos e limitações |

Lida e renderizada a única página da prancha EMoD de 23-10-18, fornecida junto aos
brasões RGB. PNG selecionado inspecionado; todos os originais preservados. Não foi
fornecido manual completo de interface. Amarelo/cinza têm divergência RGB/hex e não
foram aplicados aos componentes; azul/ciano coincidem. Hierarquia tipográfica e
dimensões são propostas de layout, não regras homologadas. Nenhum favicon foi criado.

Comandos: `.\.venv\Scripts\python.exe scripts/sync-branding.py` para gerar tema;
`.\scripts\run-demo.cmd` para abrir o serviço local; `.\scripts\check.cmd` para
verificações offline. **210 testes passaram e 1 integração foi excluída**; lock,
Ruff e formatação aprovados. Conferidas igualdade tema/tokens, existência do logo
e seis cópias de fontes idênticas. Wheel construído offline: 40 arquivos, tokens e
logo incluídos, cache e documentos internos ausentes. PyMuPDF usado isoladamente
em `.cache/branding-tools`, sem alteração das dependências ou lock da aplicação.

Serviço temporário em `127.0.0.1:8515`: saúde e página inicial responderam HTTP 200;
Rethink Sans Regular e Literata Semibold também responderam 200. O serviço anterior
da porta 8501 não foi alterado; o serviço temporário 8515 foi encerrado ao concluir.
AppTest verificou filtros, vazio, bloqueio real e erro
de configuração com a nova apresentação. Computer Use interrompeu a revisão antes
da captura do navegador porque não conseguiu confirmar a URL atual; nenhuma revisão
visual da aplicação é declarada concluída.

Não executados: conexão real, homologação funcional/visual, exportações novas,
implantação, commit ou push. Matheus e responsável institucional devem revisar a
aplicação, confirmar amarelo/cinza, hierarquia, tamanhos mínimos, favicon e condições
de distribuição das fontes. Talita deve avaliar legibilidade e uso. Pendências de
fontes/chaves do DBA e de acesso da DSI permanecem; fases 3–7 não iniciadas.

## Implementação complementar do Prompt 2 — 28/10/2026

Usada a especificação encontrada em `docs/ROTEIROS_ANALISES_VRAC.local.md`; o caminho
singular sem sufixo informado na solicitação não existe. Preservadas as alterações
documentais e exclusões já presentes. Nenhum arquivo interno foi incluído no pacote.

- `config/analyses.yaml` e `catalog.py`: versão `phase2-workflows-v4`, associação
  fechada dos seis roteiros às três famílias e rejeição de associação incompatível.
- `contracts.py`: papéis separados de departamento histórico e distribuição,
  quadro/categoria, situação e entidades acadêmicas; percentual docente previsto
  para o contrato de participação, sem calcular ou aprovar regra de QP.
- `workflows.py`: contratos de solicitação e resultado por período/métrica,
  planejamento de dependências, 24 decisões pendentes com responsáveis, filtros
  fechados, proteção do denominador QP e estados independentes das quatro curvas.
  Sem SQL, conexão, cálculo de indicadores ou detalhe pessoal na implementação.
- `__main__.py`: CLI lista roteiros, dependências e impedimentos ao Prompt 3.
- `tests/test_workflows.py`: 28 testes de contratos e cenários sintéticos, incluindo
  bolsa bloqueada sem afetar outras curvas, períodos sobrepostos, filtro QP,
  departamento histórico, cobertura incompleta, base zero e ausência de fallback real.
- Atualizados catálogo documental, contexto, plano, decisões e este estado.

Comando de validação: `.\scripts\check.cmd` — **210 testes passaram, 1 integração
excluída**, lock offline, Ruff e formatação aprovados. CLI de conferência:
`.\.venv\Scripts\python.exe -m vrac.analyses`. A suíte anterior tinha 182 testes;
os novos casos validam contratos, não aprovação ou execução das 38 regras de aceite.

Não executados: testes reais, consultas, conciliação institucional, novas telas,
homologação funcional/visual, implantação, commit ou push. Matheus autorizou avanço
condicional ao Prompt 3; fonte, população, identidade, referência temporal, fórmula
e caso de comparação docente continuam sem aprovação. A fase 3 não foi iniciada.
Talita e fonte validam os conceitos e exemplo; DBA confirma chaves/fontes/cobertura;
Matheus registra evidências; DSI valida acesso e escopos. Branding permanece pendente.

## Roteiros detalhados das análises — 28/10/2026 (registro anterior)

A pedido de Matheus, preparada documentação funcional detalhada para traduzir as
análises indicadas nos dois painéis em roteiros do aplicativo. A entrega permanece
documental, dentro da fase 2. Nenhum cálculo, consulta de análise, tela, dependência
ou contrato executável foi alterado. Fases 3–7 continuam não iniciadas.

O arquivo interno `docs/ROTEIROS_ANALISES_VRAC.local.md` tem seis roteiros: situação
geral do departamento, geral e QP, histórico semestral, carga horária, dupla função
e funções administrativas, e o gráfico geral de alunos. Inclui filtros em tabela,
regras encontradas e propostas, sequência de uso, saídas, templates descritivos,
contratos lógicos, exportações propostas, 24 decisões pendentes e 38 casos de aceite
futuros. Casos descritos não são testes executados nem regras homologadas.

O inventário interno `docs/EVIDENCIAS_PAINEIS_VRAC.local.json` registra cinco páginas
e 59 visuais com consulta, incluindo seletores, IDs, títulos, campos, agregadores,
filtros resumidos e hashes dos PBIX. Inspeção estática local somente dos JSON de
`Report/definition/`; sem leitura do DataModel, conexões, credenciais ou registros.
As fórmulas vêm da referência semântica preexistente e foram cruzadas por nome com
os visuais; o DAX binário dos PBIX não foi reextraído nesta entrega.

Especificação e inventário ficam excluídos do Git e do contexto Docker, como as
demais referências internas. Não houve commit, push, envio a serviços externos ou
publicação. O catálogo empacotável permanece com três famílias e nove variantes.

| Arquivo alterado ou criado | Finalidade |
|---|---|
| `docs/ROTEIROS_ANALISES_VRAC.local.md` — local, ignorado | Especificação funcional detalhada para Talita e desenvolvimento |
| `docs/EVIDENCIAS_PAINEIS_VRAC.local.json` — local, ignorado | Rastreabilidade de páginas e visuais dos dois painéis |
| `.gitignore`, `.dockerignore` | Excluir os dois novos artefatos internos |
| `docs/ANALYSIS_CATALOG.md` | Relacionar roteiros documentais às famílias existentes, sem mudar runtime |
| `docs/PROJECT_CONTEXT.md`, `docs/PLAN.md` | Registrar escopo documental atual e preservar limites de fase |
| `docs/DECISIONS.md` | Registrar D-018, sem aprovação institucional presumida |
| `docs/README.md` | Apontar documentos locais e explicar indisponibilidade em outros clones |
| `docs/STATUS.md` | Registrar entrega, verificações, limites e validações necessárias |

### Verificações desta documentação

| Verificação executada | Resultado |
|---|---|
| Script Python inline via `.\.venv\Scripts\python.exe -` | Aprovado: UTF-8, cercas de código, seis roteiros, 24 decisões, 38 casos futuros, 18 links locais/âncoras, estrutura JSON, cinco páginas e 59 visuais conferidos nos PBIX |
| Hashes SHA-256 dos dois PBIX e da referência semântica | Conferidos; fontes preservadas e correspondentes ao inventário |
| Revisão paralela de docentes e alunos | Correspondências semânticas revisadas; regras legadas separadas de propostas |
| Revisão crítica independente | Corrigidos tratamento de QP com classificação incompleta e um link sem âncora; sem alteração do documento original |
| `git check-ignore -- docs/ROTEIROS_ANALISES_VRAC.local.md docs/EVIDENCIAS_PAINEIS_VRAC.local.json` | Ambos ignorados; exclusões Docker também conferidas |
| `git diff --check` | Aprovado, sem erros de whitespace |

Comando para abrir a documentação a partir da raiz:
`Invoke-Item .\docs\ROTEIROS_ANALISES_VRAC.local.md`.
Para validar a leitura do inventário:
`.\.venv\Scripts\python.exe -m json.tool .\docs\EVIDENCIAS_PAINEIS_VRAC.local.json > $null`.
Nenhum desses comandos consulta o banco ou executa análises.

**Não executados:** suíte da aplicação, DAX, Power Query, refresh, banco real,
conciliação numérica, RLS por usuário, homologação funcional/visual ou implantação.
Não houve mudança de comportamento executável que justificasse repetir a suíte.
Os 182 testes registrados na entrega anterior continuam evidência histórica.

**Riscos e bloqueios:** composição atual e presença histórica não são a mesma
população; QP sem classificação completa não permite participação conclusiva;
unidade e unicidade de Horas Reais permanecem pendentes; dupla função/gratificação
não comprovam cargo administrativo; séries acadêmicas têm populações distintas.
Não há fonte física, regra, acesso ou branding homologados por esta documentação.

**Validação necessária:** Talita e responsáveis pelas fontes aprovam população,
unidade, QP, calendário, quatro curvas acadêmicas e critérios/vigência de funções;
DBA confirma objetos, chaves, cardinalidade, cobertura e leitura autorizada; DSI
valida autenticação, escopos, TLS, cache e exportação; Matheus registra decisões,
casos sanitizados e a próxima fase autorizada. Matheus e responsável institucional
validam o branding antes da apresentação visual. As 24 decisões detalhadas ficam
no documento local; pendências bloqueiam apenas resultados dependentes.

## Preparação do commit local — 28/10/2026

A pedido de Matheus, reunidas as alterações pendentes de catálogo, contratos,
documentação, estrutura de branding e consulta SQL de referência para commit local.
Os arquivos internos explicitamente ignorados permanecem fora do versionamento.
Nenhuma consulta SQL foi executada e nenhuma fonte ou regra institucional foi aprovada
por este registro. Não houve avanço de fase ou publicação.

Verificações repetidas: `.\scripts\check.cmd` concluiu com código 0, lock offline,
Ruff e formatação aprovados; **182 testes passaram e 1 integração foi excluída**.
`git diff --check` não encontrou erros de whitespace. Não executados testes de banco,
homologação funcional ou visual. As validações de Matheus, DSI, DBA e Talita descritas
neste documento permanecem pendentes.

## Revisão da base das análises — 27/10/2026

Matheus forneceu o caminho local de `docs/ANALISE_MODELOS_SEMANTICOS_VRAC.md` e autorizou
seu uso nesta revisão. O documento original foi preservado; os registros de inspeção
abaixo continuam como histórico da extração anterior.

- `config/analyses.yaml`: versão `phase2-semantic-baseline-v3`, baseada em documento
  detalhado disponível na revisão, com quatro variantes docentes, quatro acadêmicas
  de matrículas e uma de Horas Reais. Todas sem seleção institucional ou fonte SQL aprovada.
- `config/semantic_model_sources.local.yaml`: mapeamento local de 12 tabelas e 399
  definições de colunas, nomes/tipos declarados, referências de medidas e papéis
  candidatos. Qualificação por modelo impede presumir que objetos homônimos são iguais.
  Não contém dados pessoais, conexão ou expressões executáveis e não é carregado pelo runtime.
- Documento detalhado e mapeamento local excluídos do Git e do contexto Docker,
  respeitando a restrição de publicação do próprio documento. O catálogo distribuível
  funciona sem esses arquivos. Nenhum commit ou push foi realizado nesta revisão.
- `catalog.py`, `contracts.py` e CLI: variantes tipadas e validação de referências,
  modelo, fonte lógica, unidade, base temporal e seleção com aprovação. Pessoas,
  matrículas funcionais e matrículas acadêmicas têm significados distintos. Mudança
  de variante ou de base temporal impede conciliação automática mesmo com números iguais.
- Revisadas população atual versus histórica, coortes/trajetória, calendário incluindo
  julho, desempates, filtros de bolsas, fontes dedicadas de horas, duplicação de linhas
  e limites de RLS. Calendário e permissões não foram implementados por inferência.
- Atualizados catálogo documental, contexto, plano, decisões, README e índice.
  Preservadas as mudanças anteriores de organização, branding e fases 1/2.

Verificações desta revisão: `.\scripts\check.cmd` aprovou lock offline, Ruff, formatação
e **182 testes; 1 teste de integração não selecionado**. A CLI
`.\.venv\Scripts\python.exe -m vrac.analyses` carregou as três análises sem consultar
fontes. Mapeamento local conferido contra os cabeçalhos de tabelas/colunas e âncoras
das medidas; hash do documento preservado:
`84bd9e833627c1e562e0018a9fad2bf806b509a723fc0172866cbcc5f39f7372`.
Wheel construído offline e conferido: 35 arquivos, catálogo incorporado idêntico ao
YAML de origem e nove variantes carregadas diretamente do pacote. Documento interno
e mapeamento local ausentes do wheel. `git check-ignore` confirmou as duas exclusões;
`git diff --check` não encontrou erros de whitespace.

Não executados: conexão real, Power Query/M, DAX, RLS por usuário, conciliação de números,
homologação funcional/visual ou implantação. DBA confirma origem física, chave e
cardinalidade; Talita escolhe população, referência temporal e critérios; Matheus/DSI
validam acesso. Sem essa confirmação, os adaptadores reais continuam bloqueados.

## Análise documental de modelo semântico — 27/10/2026

- A pedido de Matheus, realizada inspeção local, somente leitura, de um PBIX
  explicitamente indicado, para explicar estrutura, fórmulas e possibilidades de
  simplificação. A explicação foi entregue na conversa; o arquivo não foi alterado.
- Metadados, relacionamentos e expressões foram inspecionados sem atualizar fontes,
  conectar ao banco ou exportar registros pessoais. Nenhum conteúdo interno foi
  incluído em consultas externas ou copiado para o repositório.
- Usado interpretador temporário separado com PBIXRay, sem alterar dependências da
  aplicação. A listagem resumida do extrator omitia relacionamentos com tabelas
  calculadas; a inspeção da base de metadados embutida corrigiu essa limitação.
- Verificações executadas: leitura da estrutura ZIP, inventário de metadados e
  revisão estática de expressões e caminhos de filtro. Não executados: avaliação
  DAX, atualização, conciliação de totais, testes de RLS por usuário ou suíte da
  aplicação, pois não houve alteração de código.
- Regras encontradas no arquivo são evidência de implementação, sem aprovação
  institucional presumida. Talita e o responsável pelos dados devem validar
  população, identidade de pessoa/vínculo, períodos e critérios de carga; Matheus
  e DSI devem conferir propagação de acesso; DBA deve confirmar fontes e chaves.
- Nenhuma fase avançou, fonte física foi homologada ou publicação foi realizada.

### Complemento: documentação consolidada dos três modelos

- A pedido de Matheus, a inspeção foi ampliada aos dois PBIX adicionais indicados
  pelo usuário. Gerado um Markdown consolidado em pasta própria de Downloads,
  fora do repositório, com os três modelos, explicações, propostas, dicionário,
  relacionamentos, DAX, regras de acesso, páginas e propriedades semânticas.
- Conteúdo interno não foi incorporado ao Git. Identificadores individuais em
  fórmulas e nomes pessoais de papéis foram mascarados; literais textuais de RLS
  foram substituídos por marcadores estáveis no documento.
- Verificação estrutural: **aprovada** para cobertura de 1.841 colunas, 152
  relacionamentos e 333 medidas; 1.028 expressões DAX não vazias reproduzidas com
  os tratamentos documentados; links internos, cercas de código e UTF-8 conferidos.
  Contagens incluem estruturas automáticas de datas; não são números institucionais.
- Comandos de extração, complemento e geração com Python/PBIXRay 0.15.5 estão
  registrados no próprio artefato. Ambiente de inspeção separado; nenhuma mudança
  nas dependências da aplicação ou nos PBIX originais.
- Não executados: Power Query/M, avaliação DAX, atualização, banco institucional,
  conciliação de totais, testes de acesso por usuário, suíte da aplicação ou
  homologação visual. Somente documentação foi alterada no repositório.
- Pendências: Talita e responsáveis pelas fontes validam conceitos, exceções e
  períodos; Matheus/DSI validam acesso e vigência; DBA confirma fontes físicas,
  chaves e granularidades. As regras encontradas não foram homologadas.
- Projetos patrocinados e análises financeiras foram documentados como referência
  solicitada; continuam fora da implementação atual. Nenhuma fase avançou.

## Entrega do Prompt 2

- [Catálogo estruturado](../config/analyses.yaml) e [definições de negócio](ANALYSIS_CATALOG.md)
  para composição docente, evolução de matrículas e carga horária, nesta ordem.
  População, granularidade, unidade, chaves, parâmetros, filtros, fórmula descritiva,
  exceções, período, responsável, versões e comparação registrados como propostas.
- Fonte física não mapeada; cinco áreas de aprovação humana pendentes por análise:
  fonte, granularidade, cálculo, comparação e aceite funcional. O dicionário sanitizado
  da fase 1 permanece modelo não preenchido; nenhuma tabela ou coluna foi inventada.
- Contratos tipados de solicitação e resultado, entidades com papéis distintos,
  unidades, filtros efetivos, UUID, datas por origem, versões, avisos e estados.
  Nulo, zero, ausência de registros, não calculável e falha permanecem distintos.
- `blocked_result()` retorna motivos e dados vazios, sem consulta, cálculo ou fallback.
  Resultados reais válidos/parciais são recusados nesta fase, inclusive após mudar
  flags do catálogo. Não existe adaptador de análise real nem SQL de análise novo.
- Referências de comparação e equivalências de cursos com vigência, fonte e registro
  de aprovação; mapas sintéticos não se aplicam a modo real. Séries permanecem
  separadas diante de pendência, conflito, vigência incompleta ou cadeia não revisada.
- Contagens com igualdade exata, sem tolerância ajustável; horas dependem de critério
  explícito de arredondamento. Conferência de referência não aprova funcionalmente
  uma análise e não força resultados atuais a coincidir com uma origem antiga.
- Sete casos determinísticos: duplicidade, nulo, zero, ausência, semestre parcial,
  denominador zero e fontes com datas distintas. Expectativas de fixtures não são
  números institucionais ou aprovação de Talita.
- PyYAML 6.0.3 acrescentado e travado no `uv.lock`; 51 pacotes resolvidos para
  desenvolvimento. Catálogo incluído no wheel e carregado sem conexão ao banco.
- Reorganização e pasta de branding anteriores preservadas. Nenhuma alteração visual;
  materiais oficiais continuam pendentes para a futura interface da fase 3.

## Verificações executadas no Prompt 2

| Verificação | Resultado |
|---|---|
| `.\scripts\check.cmd` | Código 0; lock offline, Ruff e formatação aprovados; **161 testes passaram, 1 integração real excluída** |
| Novos testes da fase 2 | 44 casos cobrindo contratos, unidades, bloqueios, proveniência, igualdade de contagens, critério de horas, referências e equivalências |
| Leitura YAML | Lista fechada, prioridades e campos validados; tags executáveis, campos duplicados, escopo extra e aprovações incompletas recusados com mensagem sanitizada |
| Resultados parciais | Preservam nulos e períodos incompletos com aviso; resultado vazio ou incompleto não pode ser válido; métricas/origens ambíguas são recusadas |
| Casos sintéticos | Determinísticos e identificados; percentual com base zero não numérico; fixture não pode virar aceite funcional humano |
| Referências | Mesmo recorte/regra/origem; atualização desconhecida ou modificada bloqueia comparação automática; extração e atualização têm significados separados |
| `.\.venv\Scripts\python.exe -m vrac.analyses` | Código 0; três definições `pending`, cinco decisões pendentes por definição; nenhuma consulta ou cálculo executado |
| Wheel offline | Gerado e inspecionado: 35 arquivos; catálogo idêntico ao YAML do repositório e carregado pelo recurso empacotado; cache, ferramentas e configuração privada ausentes |

Não executados: conexão real, inventário real, cálculo de análises, conciliação com
referência de Talita, homologação funcional/visual, implantação ou execução de integração.
O guia permite esta preparação sem metadados aprovados; isso não conclui a validação
institucional da fase 1 nem autoriza avançar à fase 3 automaticamente.

## Arquivos do Prompt 2

| Grupo | Arquivos criados ou ajustados |
|---|---|
| Contratos e definições | `src/vrac/analyses/{__init__,__main__,contracts,catalog,references,courses,synthetic_cases}.py` |
| Catálogo e modelos | `config/analyses.yaml`, `config/reference_case.example.yaml`, `config/course_equivalences.example.yaml` |
| Dependências e distribuição | `pyproject.toml`, `uv.lock` |
| Testes | `tests/test_analysis_catalog.py`, `tests/test_analysis_contracts.py`, `tests/test_analysis_references.py` |
| Documentação | `docs/ANALYSIS_CATALOG.md`, `README.md`, índice, contexto, plano, arquitetura, decisões, prévia e este estado |

A lista curta de decisões para Talita e para os responsáveis pelos dados está no
[catálogo](ANALYSIS_CATALOG.md#decisões-curtas-para-validação-humana). Matheus deve
liberar somente material sanitizado autorizado e manter o mapa físico privado externo.

## Organização do repositório e branding — 27/10

- Documentação agrupada: prévia em `docs/guides/`, descoberta/dicionário/solicitações
  DSI em `docs/operations/` e guia original em `docs/references/`. O conteúdo do guia
  foi preservado e os links relativos foram ajustados.
- [Índice da documentação](README.md) e mapa do repositório no README principal,
  mantendo contexto, plano e estado nos caminhos estáveis de `docs/`.
- Criada [assets/branding/](../assets/branding/README.md), com pastas para logos,
  ícones, fontes, manuais e templates e um modelo documental de tokens de identidade.
- Branding PUC-Rio obrigatório registrado nas instruções, contexto, plano,
  arquitetura e decisões. Nenhum logo, cor, fonte ou variante oficial foi presumido.
- Matheus deve adicionar os materiais oficiais e identificar o responsável
  institucional que validará a aplicação visual. O tema atual permanece provisório;
  o modelo de tokens não é carregado pela aplicação e a interface não foi redesenhada.
- Esta manutenção altera organização e documentação; código, SQL executável,
  dependências e comandos de execução permanecem nos mesmos caminhos.

Verificações desta manutenção: links locais, sintaxe TOML, integridade do guia e diff.
A suíte de aplicação não foi repetida, pois o comportamento executável não foi alterado;
os 117 testes da fase 1 continuam como registro histórico, não como nova execução.

## Entrega da fase 1

- Extra opcional `sqlserver`: SQLAlchemy 2.1.6 e pyodbc 5.3.0 no lock; 50 pacotes
  resolvidos no ambiente de desenvolvimento. Instalar bibliotecas não confirma SGBD.
- Configuração externa explícita em `dbconfig.toml`, sem busca de credenciais ou
  leitura automática de `.env`. Endpoint, porta, banco, schemas, driver e autenticação
  precisam ser informados pelo operador; confirmações de SGBD e escopo são obrigatórias.
- CLI e atalhos manuais `diagnose-db.cmd`/`inventory-db.cmd`. Sem `--execute`, não
  há leitura da configuração, importação do adaptador ou tentativa de conexão.
- Adaptador lazy com SQLAlchemy/pyodbc, TLS e certificado validados, escape ODBC,
  timeout de login e consulta, descarte de recursos e mensagens fixas de erro.
  Logs exclusivos do engine/pool impedem emissão de erros brutos durante limpeza.
- Prova `SELECT 1` em arquivo revisado e quatro consultas fixas de catálogo,
  limitadas ao banco e schemas aprovados, com parâmetros vinculados e truncamento.
  Visibilidade é sempre desconhecida; ausência de metadados não significa inexistência.
- Saídas externas em subpasta UUID nova, protegida antes da consulta: DACL NTFS do
  usuário no Windows; diretório 0700 e arquivo 0600 no POSIX. Nenhum nome físico no console.
- Modelos agregados de qualidade/cardinalidade desabilitados, sem renderização ou
  execução pela CLI; revisão de objetos, filtros e custo permanece obrigatória.
- [Roteiro de execução](operations/DATABASE_DISCOVERY.md), revisão de privilégios pelo DBA e
  [dicionário sanitizado](operations/SANITIZED_DATA_DICTIONARY.md) com material exato para a fase 2.

## Verificações executadas na fase 1

| Verificação | Resultado |
|---|---|
| `.\scripts\bootstrap.cmd --sqlserver` | Código 0; instalação opcional conforme lock, sem alterar política de execução ou driver do sistema |
| `.\scripts\check.cmd` | Código 0; lock offline, Ruff e formatação aprovados; **117 testes passaram, 1 integração real excluída** |
| Configuração/conexão por mocks | Validação estrita, confirmações, caminhos externos, timeouts, escape ODBC, TLS, fechamento e descarte em falhas |
| Erros e logs de limpeza | Categorias sanitizadas; teste de NullPool real com DBAPI fictícia confirma que falhas de reset/close não expõem mensagem bruta |
| Inventário por mocks e compilação MSSQL | Escopos, TOP/IN vinculados, limite de consultas, truncamento, cobertura desconhecida, relações/tipos externos omitidos e resultados parciais |
| CLI por mocks | Ajuda e bloqueio sem opt-in, autorização antes de dados, saída protegida antes do banco e mensagens sem caminhos/SQL/identidade |
| Saída privada em arquivos temporários sintéticos | Proteção NTFS executada neste Windows, gravação exclusiva, recusa de sobrescrita e interrupção antes de dados quando ACL falha |
| Regressão da demonstração | Filtros, vazio, configuração inválida e modo real bloqueado continuam cobertos; timeout do AppTest ajustado para 15 s na inicialização local |
| Driver nativo na suíte padrão | `pyodbc.connect`, `pyodbc.drivers`, `Engine.connect` e rede bloqueados; testes usam somente mocks/DBAPI fictícia |
| CLI instalada e atalhos `--help` | Código 0; nenhum arquivo privado ou banco acessado |
| Wheel offline | Gerado e inspecionado: 27 arquivos, cinco consultas fixas incluídas; ferramentas locais, cache e configuração privada ausentes |
| Instalação base isolada sem extra | `uv sync --locked --offline --no-dev --no-editable`: 42 pacotes; CLI e SQL empacotado verificados sem SQLAlchemy/pyodbc |
| Exclusões e diff | Configuração real, saídas e cache ignorados; exemplos/código versionáveis; `git diff --check` sem erros |
| Bootstrap `.ps1` alterado | Sintaxe conferida pelo parser; execução não feita devido à política existente |

A primeira tentativa auxiliar de instalar o wheel offline por resolução aberta de `uv pip`
não encontrou metadados de índice no cache. A instalação base foi então conferida usando
o lock com `uv sync --locked --offline`, sem liberar rede ou alterar dependências.

Não foram executados: leitura de configuração real, enumeração de drivers reais,
conexão institucional, inventário real, consultas de qualidade, integração real,
revisão de privilégios no banco, homologação DSI/Talita ou implantação. O teste de
integração marcado exige seleção explícita, `--run-db-integration` e `--db-config`
externo; permanece reservado ao operador fora da sessão do agente.

## Arquivos da fase 1

| Grupo | Arquivos criados ou ajustados |
|---|---|
| Descoberta | `src/vrac/db/{__init__,__main__,config,errors,connection,diagnostic,inventory,private_io,cli}.py` |
| SQL revisado | `sql/diagnostics/connection_probe.sql`, quatro arquivos de `sql/catalog/`, três templates de `sql/quality/` e `sql/README.md` |
| Configuração | `config/database.example.toml`, `config/quality_checks.example.toml`, `pyproject.toml`, `uv.lock`, `.gitignore`, `.dockerignore` |
| Comandos | `scripts/diagnose-db.cmd`, `scripts/inventory-db.cmd`, `scripts/bootstrap.cmd`, `scripts/bootstrap.ps1`, `scripts/check.cmd` e `scripts/check.ps1` |
| Testes | `tests/test_db_{cli,config,connection,integration,inventory}.py`, `tests/test_private_output.py`, `tests/conftest.py`, `tests/test_ui.py` |
| Documentação | `README.md`, `docs/operations/DATABASE_DISCOVERY.md`, `docs/operations/SANITIZED_DATA_DICTIONARY.md`, contexto, plano, arquitetura, decisões e este estado |

## Fundação preparada na fase 0 — registro de 26/10

- Contexto, plano por fases, arquitetura, decisões e solicitações para DSI/DBA.
- Python 3.12.15 gerenciado em `.tools/python`, uv 0.13.5 em `.tools/uv` e `.venv` local.
- `pyproject.toml` e `uv.lock`: 48 pacotes resolvidos/instalados, incluindo o projeto.
  Versões principais: Streamlit 1.66.1, pandas 3.1.0, Matplotlib 3.11.2,
  pytest 9.1.1 e Ruff 0.17.2. Backend de construção Hatchling 1.32.4 fixado.
- Configuração pública estrita; demonstração sintética como padrão e dados reais sempre negados.
- Exemplos determinísticos com docentes repetidos por mês/vínculo, ausência, zero,
  período vazio, compartilhamento, classificação ausente e atuação interdepartamental.
- Tela em português, marca DEMONSTRAÇÃO, ação explícita, filtros em tabela e remoção
  da prévia quando a seleção muda. Nenhum cálculo institucional está implementado.
- Exclusões Git/Docker e convenções de edição; nenhum segredo ou dado institucional
  foi necessário para construir ou testar esta entrega.

## Verificações da fase 0 — registro de 26/10

| Verificação | Resultado |
|---|---|
| Instalação inicial com `.venv` inexistente | Python baixado localmente e 48 pacotes instalados pelo lock, com HTTPS e validação normal de certificados |
| Integridade do executável uv baixado | SHA256 do arquivo comparado com o hash fixado do release oficial |
| `.\scripts\bootstrap.cmd` após a instalação inicial | Código 0; Python existente reconhecido; 48 pacotes conferidos por `uv sync --locked` |
| `.\scripts\check.cmd` | Código 0; lock conferido offline, estilo e formatação aprovados; **20 testes passaram** |
| Configuração e autorização | Padrões seguros, lista pública de variáveis, configuração inválida sanitizada e acesso real negado nos três ambientes |
| Dados e interface via AppTest | Determinismo, cenários extremos, ausência distinta de zero, seleção fechada, ação explícita, troca de filtros e modo real bloqueado |
| Isolamento da suíte | Conexões normais bloqueadas, inclusive loopback; somente IPC interno de `socketpair` permitido para asyncio no Windows |
| `.\scripts\run-demo.cmd` | Serviço iniciou somente em `127.0.0.1:8501`, com telemetria desativada e sem abrir navegador |
| Saúde e página inicial do serviço local | `/_stcore/health`: HTTP 200, `ok`; `/`: HTTP 200 |
| Exclusões Git | Credenciais exemplificativas, ambientes, cache e dados privados ignorados; configuração de exemplo e código continuam versionáveis |
| Sintaxe dos scripts `.ps1` | Parser PowerShell aprovou; execução bloqueada pela política existente do Windows |

A primeira instalação usou comandos diretos revisados, pois este Windows não executa
`.ps1`. Os comandos `.cmd` são a interface de uso principal; não alteram ExecutionPolicy,
PATH, perfil ou registro do Windows. A demonstração foi iniciada somente para conferência
local, sem publicação ou acesso institucional.

## Limites e verificações não executadas

- Bootstrap completo partindo também de `.tools` vazia pela implementação `.cmd` ainda
  não foi repetido; a instalação inicial fez download com hash validado e criou `.venv`
  limpa, e a execução posterior do launcher foi verificada. O fluxo de download inclui
  também comparação com o `.sha256` oficial.
- Windows ARM64 e ambiente do servidor não foram testados; suporte previsto precisa
  ser conferido na plataforma efetivamente aprovada.
- Revisão visual em navegador e avaliação de usabilidade por Talita ainda não realizadas;
  os testes de interface executados foram automatizados via AppTest. Em 27/10, a prévia
  local respondeu HTTP 200, mas o Computer Use interrompeu a revisão visual por falta
  de suporte à política de URLs no navegador Windows atual. Roteiro em [PREVIEW.md](guides/PREVIEW.md).
- Sem conexão ao banco, credenciais, inventário, consultas reais, conciliação funcional,
  autenticação institucional, teste de segurança em homologação ou implantação.
- SQL Server permanece hipótese. Em 27/10, Matheus autorizou o envio ao remoto GitHub
  configurado; a API confirmou `matheusmaccioly/relatorios-automatizados_VRAC` como privado.
  Esse envio de código e dados sintéticos não representa implantação do aplicativo
  nem autorização para compartilhar fontes ou metadados institucionais.

## Validações externas e próximo incremento

| Responsável | Pendência |
|---|---|
| Matheus | Confirmar repositório privado/autorizado; executar diagnóstico/inventário fora da sessão do agente; revisar e liberar somente material sanitizado |
| DSI | Servidor/plataforma, rede, HTTPS, login institucional, autorização, segredos, retenção e operação |
| DBA | SGBD, autenticação, fontes e escopos aprovados, conta técnica de leitura e limites de consulta |
| Talita | Avaliar a demonstração e, antes dos cálculos reais, aprovar definições e caso de referência da composição docente |

Próximos passos: confirmar SGBD e escopos com DSI/DBA e executar manualmente as ferramentas
da fase 1, fora da sessão do agente; obter o dicionário sanitizado e o aceite humano das
definições e da referência de composição docente antes da implementação real.
A lista detalhada está em [DSI_REQUESTS.md](operations/DSI_REQUESTS.md). Nenhuma pendência foi
tratada como aprovação nem exige modificar o cálculo oficial para avançar.

## Arquivos da fundação — registro de 26/10

| Grupo | Arquivos |
|---|---|
| Instruções e setup | `AGENTS.md`, `README.md`, `pyproject.toml`, `uv.lock`, `.python-version`, `.editorconfig`, `.gitattributes`, `.gitignore`, `.dockerignore`, `.streamlit/config.toml` |
| Aplicação | `app.py`, `src/vrac/__init__.py`, `settings.py`, `authorization.py`, `synthetic.py`, `ui.py` no mesmo pacote |
| Configuração e SQL | `config/settings.example.toml`, `sql/README.md` |
| Comandos Windows | `scripts/bootstrap.cmd`, `check.cmd`, `run-demo.cmd`; alternativas `bootstrap.ps1`, `check.ps1`, `run-demo.ps1` e `uv-env.ps1` na mesma pasta |
| Testes | `tests/conftest.py`, `test_foundation.py`, `test_ui.py`, `test_offline.py` |
| Documentação | `docs/PROJECT_CONTEXT.md`, `PLAN.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `DSI_REQUESTS.md`, `STATUS.md` |

O arquivo `docs/references/Guia_Desenvolvimento_VRAC_Codex.md` já existia e foi mantido sem alterações.

### Prévia local — 03/11/2026

A pedido de Matheus, PostgreSQL sintético iniciado com verificações aprovadas e conta somente leitura. Streamlit já respondia em http://127.0.0.1:8501; endpoint de saúde retornou HTTP 200 (ok). Nova instância recusada porque a porta está ocupada. Sem alteração de código, avanço de fase ou publicação. Suíte de testes e conferência funcional no navegador não executadas nesta operação; Matheus pode conferir os roteiros na prévia.
# Higiene de configurações — 03/11/2026

Novos arquivos YAML, YML e TOML são ignorados por padrão, com exceções para
exemplos e configurações essenciais do projeto. Arquivos já rastreados continuam
versionados; o `.gitignore` não remove arquivos do histórico nem protege segredos.


## 2026-11-10 — Conciliação da navegação com a origem institucional

A pedido de Matheus, integrada à navegação por áreas da main a origem docente
institucional pseudonimizada, com seletor explícito, autenticação e autorização
própria. A demonstração sintética continua separada. Trocar a origem limpa os
resultados e arquivos da sessão; falhas não acionam dados fictícios.
Exportações identificam a natureza dos dados. Análises sem fontes permanecem
bloqueadas, inclusive R06 na origem docente. Não há avanço de fase ou homologação.

Publicação web autorizada explicitamente nesta tarefa. CSVs, materiais de origem
e registros operacionais individuais permanecem locais. Mudanças locais anteriores
foram preservadas e há uma cópia recuperável no stash. Ver
[guia de origens e publicação](guides/ORIGENS_E_PUBLICACAO.md) para uso e comandos.
Validação analítica segue pendente com Matheus/Talita; acesso e operação com DSI/DBA.

Validação desta conciliação: 593 testes offline passaram, 1 teste de integração
excluído; Ruff e formatação aprovados. A primeira execução foi interrompida por
permissões na pasta temporária padrão do Windows; a execução completa em pasta
própria passou. Porta local 8530 reiniciada e conferida com seletor institucional
e login. Testes de banco não foram repetidos nesta conciliação de front.
