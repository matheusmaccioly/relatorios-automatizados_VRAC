# Desempenho das exportações no Next.js

Medição de 30/11/2026. Comparei as builds de produção anterior e
otimizada, com o cache de recortes ligado nas duas. Usei as mesmas URLs,
os mesmos filtros e arquivos fictícios com os mesmos hashes da
[medição anterior do cache](DESEMPENHO_CACHE_NEXT.md). Na amostra maior,
os JSONs têm cerca de 2,5–2,6 MB. O TSV de Pagantes é igual nas duas
amostras.

## O que mudou

- O PDF prepara os canais de cor e de transparência do logotipo da
  capa durante a build e os incorpora em resolução original. A geração
  continua incluindo gráficos, filtros e o anexo de turmas em Carga
  Horária. Se o recurso preparado estiver ausente ou corresponder a
  outra versão da imagem, o gerador abre o PNG diretamente.
- O ZIP usa renderização nativa assíncrona em lotes de até três imagens.
  Quando o mesmo SVG atende a dois caminhos no ZIP, ambos recebem o
  mesmo PNG. Os caminhos, os CSVs, os textos e a compressão do pacote
  são preservados.

## Medianas por análise

Os números mostram **antes → depois** em milissegundos, da requisição
HTTP em loopback até o fim do download. Para cada formato e cenário,
medi um primeiro download após abrir cada recorte e seis pares
subsequentes com ordem alternada. As tabelas usam os seis pares.

### Arquivos fictícios originais

| Análise | PDF mediana (ms) | PDF variação | PDF P90 (ms) | ZIP mediana (ms) | ZIP variação | ZIP P90 (ms) |
| :-- | --: | --: | --: | --: | --: | --: |
| Panorama docente | 1.002,3 → 90,7 | −91,0% | 1.049,9 → 118,3 | 420,9 → 360,2 | −14,4% | 433,9 → 407,8 |
| Comparação de Docentes | 992,8 → 107,3 | −89,2% | 1.039,0 → 144,4 | 233,0 → 121,3 | −47,9% | 240,0 → 124,4 |
| Carga Horária | 1.126,1 → 192,7 | −82,9% | 1.149,6 → 251,5 | 581,9 → 468,5 | −19,5% | 634,6 → 586,4 |
| Histórico de Docentes | 992,5 → 112,0 | −88,7% | 1.231,8 → 137,5 | 231,7 → 150,1 | −35,2% | 290,2 → 174,8 |
| Gratificações | 987,2 → 87,7 | −91,1% | 1.045,1 → 107,5 | 96,8 → 56,0 | −42,1% | 132,1 → 75,4 |
| Análise Geral de Alunos | 999,8 → 107,2 | −89,3% | 1.049,2 → 140,9 | 368,7 → 271,2 | −26,4% | 385,0 → 363,2 |
| Bolsas | 1.029,7 → 129,2 | −87,4% | 1.404,9 → 157,4 | 104,9 → 75,3 | −28,2% | 159,1 → 84,4 |
| Pagantes × Bolsistas | 981,4 → 101,1 | −89,7% | 1.148,5 → 152,0 | 196,8 → 100,8 | −48,8% | 258,2 → 167,2 |

### Arquivos fictícios ampliados

| Análise | PDF mediana (ms) | PDF variação | PDF P90 (ms) | ZIP mediana (ms) | ZIP variação | ZIP P90 (ms) |
| :-- | --: | --: | --: | --: | --: | --: |
| Panorama docente | 1.028,6 → 92,6 | −91,0% | 1.496,6 → 143,9 | 436,9 → 365,7 | −16,3% | 464,4 → 391,4 |
| Comparação de Docentes | 1.026,8 → 96,3 | −90,6% | 1.308,7 → 140,2 | 234,1 → 138,9 | −40,7% | 304,1 → 278,7 |
| Carga Horária | 1.101,2 → 196,0 | −82,2% | 1.142,8 → 264,5 | 585,0 → 498,6 | −14,8% | 672,3 → 861,2 |
| Histórico de Docentes | 978,7 → 99,0 | −89,9% | 1.270,2 → 127,3 | 229,9 → 181,3 | −21,2% | 356,7 → 193,6 |
| Gratificações | 978,9 → 101,3 | −89,7% | 1.093,5 → 122,0 | 86,2 → 64,2 | −25,4% | 131,8 → 138,6 |
| Análise Geral de Alunos | 1.013,0 → 126,1 | −87,5% | 1.060,1 → 143,3 | 365,7 → 278,9 | −23,7% | 407,0 → 342,3 |
| Bolsas | 989,8 → 99,6 | −89,9% | 1.033,3 → 129,2 | 92,2 → 70,8 | −23,2% | 98,1 → 132,1 |
| Pagantes × Bolsistas | 1.004,2 → 105,2 | −89,5% | 1.146,7 → 151,5 | 212,0 → 101,6 | −52,1% | 225,6 → 137,3 |

## Leitura dos resultados

- A mediana do PDF caiu entre 82% e 91%. O intervalo das medianas
  passou de aproximadamente 979–1.126 ms para 88–196 ms. Mesmo no
  primeiro PDF solicitado de um processo na amostra original, o
  Panorama caiu de 1.358 para 385 ms.
- A mediana do ZIP caiu entre 14% e 52%. Na amostra ampliada, a Análise
  Geral de Alunos caiu de 365,7 para 278,9 ms e Pagantes × Bolsistas
  de 212,0 para 101,6 ms.
- Com seis observações, o P90 da tabela corresponde ao maior tempo
  observado. Em Carga Horária na amostra ampliada, o ZIP teve uma
  mediana menor e um pico de 861,2 ms após a alteração.

## Verificação do conteúdo

- Comparei o texto e os pixels de todas as páginas dos PDFs das oito
  análises nas duas amostras e do consolidado da amostra original.
  No consolidado ampliado, ambos os PDFs têm 1.459 páginas. Comparei
  o conteúdo interno das 1.458 páginas após a capa e renderizei a
  capa e três páginas distribuídas pelo documento. As 216 páginas
  renderizadas ficaram idênticas pixel a pixel. O PDF de Carga Horária
  preservou as 24 páginas, incluindo o anexo de turmas.
- Os ZIPs das oito análises e do consolidado mantiveram cada arquivo
  interno byte a byte, incluindo CSVs, PNGs e `LEIA-ME.txt`.
  Os CSVs baixados separadamente mantiveram o conteúdo e a contagem.
- Passaram os 46 testes, `npm.cmd run check`, `npm.cmd run build` e
  `npm.cmd run verify:local` com e sem o TSV fictício de Pagantes.

## Investigação do pico no ZIP de Carga Horária — 01/12/2026

Repeti o recorte ADM, situação ATIVO e semestre 2026.2, com o mesmo
arquivo fictício ampliado da medição anterior. Ele contém 5.640
registros em cada uma das três tabelas de origem. O ZIP do recorte
contém oito arquivos, incluindo 60 vínculos, 60 turmas e quatro PNGs.

Na repetição inicial, um de 32 downloads seguidos chegou a 874,2 ms.
O servidor começou a responder após 871,9 ms. A mediana foi 512,7 ms
e o P95 foi 736,9 ms. Em outros 16 downloads precedidos pelo ZIP de
Comparação de Docentes, o maior tempo foi 741,5 ms.

Em 16 execuções instrumentadas do gerador, a consulta com o recorte
já aberto levou mediana de 0,8 ms, a preparação dos CSVs e SVGs levou
2,3 ms e a compactação levou 33,3 ms. Os lotes de imagens levaram
466,7 ms. A prévia `docentes.png`, de 1.180 × 3.643 pixels, ficou no
caminho mais demorado do lote, com mediana de 447,0 ms entre
renderização nativa e codificação. No maior pico instrumentado, os
lotes consumiram 1.232,2 ms de um total de 1.286,0 ms.

O ZIP de Carga Horária agora reaproveita o PNG quando o SVG e a
versão das fontes são os mesmos. O limite por processo é de 64
imagens e 8 MiB de PNGs. A consulta, os CSVs e a montagem do
ZIP ocorrem em todo pedido. Uma alteração visível no gráfico muda
o SVG e provoca nova renderização.

### Resultado com a otimização

Medi as builds de produção anterior e otimizada pela mesma URL HTTP
local. Alternei a ordem das builds a cada par e cronometrei até o fim do
download. Os resultados estão em milissegundos, **antes → depois**.

| Condição | Pares | Mediana | P95 | Máximo |
| :-- | --: | --: | --: | --: |
| Downloads seguidos | 32 | 505,1 → 51,3 | 684,4 → 81,6 | 684,6 → 94,6 |
| Após ZIP de Comparação de Docentes | 16 | 494,5 → 41,1 | 589,2 → 79,2 | 589,2 → 79,2 |
| PNGs frios, processo e recorte aquecidos | 8 | 523,0 → 506,7 | 672,8 → 577,8 | 672,8 → 577,8 |

Nos 48 pedidos com PNGs reaproveitados, o máximo foi 94,6 ms. O
primeiro download após iniciar cada processo e abrir a página
levou 772,2 ms na build anterior e 824,9 ms na otimizada, uma
observação por versão. No ensaio com PNGs frios, alterei somente a
data de modificação de uma cópia temporária da fonte tipográfica
entre pares. O conteúdo, os filtros e o ZIP ficaram iguais. Esse
ensaio mede o custo de voltar a renderizar as imagens com a consulta
já aquecida. O P95 de uma série de oito ou 16 leituras coincide com
seu máximo pelo método de posição usado.

Verifiquei o hash de cada uma das oito entradas contra o ZIP de
referência. Alterar uma turma atualizou o CSV correspondente. Alterar
Horas Reais atualizou também a prévia e o gráfico de distribuição.
Ao retirar a fonte, a rota retornou 503. Ao restaurá-la, o ZIP voltou
a coincidir com a referência. Passaram os 48 testes, a checagem de
tipos, a build e a verificação local com e sem o TSV de Pagantes.

## Primeiro download do ZIP de Carga Horária — 01/12/2026

A prévia `docentes.png` com 40 linhas ou mais é renderizada em
duas faixas em paralelo, com os elementos nas coordenadas originais.
O zlib nativo codifica o PNG com as faixas na ordem das linhas.
Quando há valores negativos, a renderização usa a imagem inteira
para preservar o eixo que cruza as faixas e aplica o mesmo encoder.
A exportação usa o caminho anterior para prévias menores, imagens
com transparência ou quando o Node não oferece CRC32 nativo.
A mudança dispensa dependências adicionais.

Comparei as duas builds de produção no mesmo recorte ADM, ATIVO,
2026.2, com a amostra fictícia ampliada conferida por hash. Usei
HTTP local com ordem alternada e cronometrei o corpo completo. No
primeiro grupo, reiniciei o processo antes de abrir a página e
solicitar o ZIP. No segundo, mantive o processo e a consulta
aquecidos e invalidei os PNGs alterando apenas a data de modificação
de cópias temporárias das fontes.

Os tempos em milissegundos mostram **antes → depois**.

| Condição | Pares | Mediana | P90 | Máximo |
| :-- | --: | --: | --: | --: |
| Primeiro ZIP depois de abrir a página | 10 | 683,2 → 604,7 | 748,1 → 634,0 | 810,3 → 688,6 |
| PNGs frios, com processo e consulta aquecidos | 16 | 501,1 → 420,6 | 573,4 → 454,4 | 597,8 → 488,1 |

A mediana caiu 11,5% no primeiro download e 16,1% com o servidor
aquecido e os PNGs frios. O ZIP passou de 330.784 para 284.467
bytes, uma redução de 14,0%.

A prévia manteve 1.180 × 3.643 pixels com os mesmos valores RGBA.
Os outros sete arquivos, incluindo os CSVs completos de 60
vínculos e 60 turmas, conservaram seus hashes. Comparei também
a prévia do ZIP com o PNG avulso após alterar Horas Reais para
valores positivos e negativos. Alterações em turmas e carga
foram refletidas no pacote, e a restauração da fonte recuperou
a versão de referência. Os 50 testes, a checagem de tipos, a build
e a verificação local com e sem o TSV fictício de Pagantes passaram.

## Paginação e exportações simultâneas — 01/12/2026

Usei a mesma build de produção e os mesmos arquivos fictícios
ampliados nas duas condições. O servidor rodou em Windows com
quatro CPUs lógicas, Node.js 24.22.1 e Next.js 16.4.6. A paginação
abre a página 2 da tabela de Carga Horária e o ZIP usa o mesmo
recorte ADM, ATIVO, 2026.2. O PDF usa o departamento ADM no ensaio
principal. O ensaio adicional usa o mesmo consolidado geral de
1.459 páginas da conferência anterior.

Cada rodada isolada solicita uma página, um ZIP e um PDF em
sequência. Cada rodada concorrente dispara esses três pedidos juntos
e espera os três terminarem. A ordem dos pedidos alterna a cada
rodada. Os quatro blocos seguiram a ordem isolado, concorrente,
concorrente, isolado, com um processo novo e o mesmo aquecimento
antes de cada bloco. Os caches de consulta ficaram aquecidos. Em
cada rodada, alterei a data de modificação de uma cópia temporária
de uma fonte para que o ZIP precisasse gerar seus PNGs.

Os tempos vão do início do pedido HTTP local ao fim da leitura do
corpo, com limite de 45 s por pedido. O monitor de memória roda em
outro processo e amostra a memória do servidor a cada 40 ms, em
intervalo nominal. Os picos abaixo são os maiores valores amostrados
nos dois blocos de cada condição. A conferência das respostas ocorre
depois da cronometragem e exige a página 2 com o intervalo 26–50 de 60,
os oito arquivos do ZIP pelos respectivos hashes e o número de páginas
esperado no PDF.

### ADM, PDF consolidado de 55 páginas

50 pedidos por fluxo em cada condição.

| Fluxo | Mediana isolado → concorrente (ms) | P95 isolado → concorrente (ms) | P95 até primeiro byte (ms) | Erros isolado → concorrente |
| :-- | --: | --: | --: | --: |
| Página 2 | 26,2 → 634,3 | 46,5 → 773,6 | 43,6 → 769,0 | 0/50 → 0/50 |
| ZIP de Carga Horária | 407,7 → 711,6 | 475,6 → 850,4 | 473,4 → 849,2 | 0/50 → 0/50 |
| PDF consolidado | 313,6 → 519,6 | 397,5 → 643,5 | 395,5 → 641,5 | 0/50 → 0/50 |

O pico amostrado de memória residente do servidor foi de **479,2 →
504,9 MiB**. Os picos dos dois blocos isolados foram 466,1 e
479,2 MiB e os concorrentes chegaram a 500,4 e 504,9 MiB. A memória
privada comprometida chegou a 564,0 → 616,8 MiB.

A paginação teve o maior aumento no P95, de 727,1 ms. A maior parte
do tempo de resposta ocorreu antes do primeiro byte.

### Consolidado geral, PDF de 1.459 páginas

Oito pedidos por fluxo em cada condição. Com esse tamanho de
amostra, o P95 corresponde ao maior tempo observado.

| Fluxo | Mediana isolado → concorrente (ms) | P95 isolado → concorrente (ms) | P95 até primeiro byte (ms) | Erros isolado → concorrente |
| :-- | --: | --: | --: | --: |
| Página 2 | 45,3 → 7.934,0 | 87,7 → 8.645,2 | 84,6 → 8.641,4 | 0/8 → 0/8 |
| ZIP de Carga Horária | 455,8 → 8.162,1 | 545,1 → 8.730,1 | 543,5 → 8.728,7 | 0/8 → 0/8 |
| PDF consolidado | 7.674,2 → 7.775,0 | 8.490,3 → 8.531,9 | 8.472,9 → 8.512,0 | 0/8 → 0/8 |

O pico amostrado de memória residente do servidor foi de **479,9 →
550,0 MiB**. Os picos dos dois blocos isolados foram 446,7 e
479,9 MiB e os concorrentes chegaram a 488,8 e 550,0 MiB. A memória
privada comprometida chegou a 537,9 → 609,2 MiB.

Quando o PDF geral rodou junto, a página e o ZIP já passavam de
8,6 s no P95 antes de receber o primeiro byte. Os 348 pedidos dos
dois ensaios passaram nas verificações, com zero erros ou tempos
limite. A carga local foi de até três pedidos simultâneos.

## PDF consolidado em worker — 01/12/2026

A rota prepara os relatórios e mantém o cache de consultas no
servidor Next.js. Um worker Node.js por processo renderiza um PDF
consolidado por vez e devolve o arquivo completo por transferência de
memória. O servidor cria o worker no primeiro download e o reaproveita
nos pedidos seguintes.

Repeti o ensaio anterior na build de produção com os mesmos arquivos
fictícios, recortes, aquecimento e ordem dos blocos. A paginação e o
ZIP usam ADM, ATIVO, 2026.2, com a prévia do ZIP regenerada em cada
rodada. Os picos de memória incluem o processo Next.js e suas threads.
Nas tabelas, as setas indicam a versão anterior e a versão com worker.

### ADM, PDF de 55 páginas

50 pedidos por fluxo em cada condição.

| Fluxo | P95 isolado (ms) | P95 simultâneo (ms) | P95 simultâneo até o primeiro byte (ms) |
| :-- | --: | --: | --: |
| Página 2 | 46,5 → 76,1 | 773,6 → 298,3 | 769,0 → 82,4 |
| ZIP de Carga Horária | 475,6 → 542,2 | 850,4 → 683,6 | 849,2 → 680,6 |
| PDF consolidado | 397,5 → 431,3 | 643,5 → 886,2 | 641,5 → 884,1 |

O pico de memória residente foi de 479,2 → 620,8 MiB na execução
isolada e de 504,9 → 643,7 MiB na simultânea. O pico de memória
privada foi de 564,0 → 806,2 MiB na isolada e de 616,8 → 819,4 MiB
na simultânea. Foram zero erros em 150 pedidos em cada condição
nas duas versões.

### Consolidado geral, PDF de 1.459 páginas

Oito pedidos por fluxo em cada condição. O P95 corresponde ao maior
tempo observado nesse tamanho de amostra.

| Fluxo | P95 isolado (ms) | P95 simultâneo (ms) | P95 simultâneo até o primeiro byte (ms) |
| :-- | --: | --: | --: |
| Página 2 | 87,7 → 95,0 | 8.645,2 → 536,5 | 8.641,4 → 402,9 |
| ZIP de Carga Horária | 545,1 → 622,4 | 8.730,1 → 1.011,9 | 8.728,7 → 1.010,3 |
| PDF consolidado | 8.490,3 → 10.317,7 | 8.531,9 → 8.479,0 | 8.512,0 → 8.460,6 |

O pico de memória residente foi de 479,9 → 649,0 MiB na execução
isolada e de 550,0 → 611,3 MiB na simultânea. O pico de memória
privada foi de 537,9 → 716,9 MiB na isolada e de 609,2 → 646,1 MiB
na simultânea. Foram zero erros em 24 pedidos em cada condição
nas duas versões.

Com o PDF geral em paralelo, o P95 caiu 93,8% na paginação e 88,4%
no ZIP. Com o PDF de ADM, as reduções foram de 61,4% e 19,6%.
O P95 do próprio PDF de ADM subiu 37,7% na execução simultânea.
Os picos de memória são do ensaio local de até três pedidos ao mesmo
tempo.

Os 348 pedidos em cada versão passaram nas verificações de paginação,
nos hashes das oito entradas de cada ZIP e na contagem de páginas de
cada PDF. Os dois PDFs comparados antes e depois, com 55 e 1.459
páginas, ficaram iguais byte a byte após normalizar a data de criação
nos metadados e o identificador do arquivo.

Passaram os 50 testes de `npm test`, a checagem de tipos e a build
de produção. A verificação via Multi-Zones passou com os arquivos
fictícios do lote `ce22d45`, com e sem o TSV de Pagantes, e solicitou
os dois PDFs em paralelo. O ensaio de desempenho usa a amostra
ampliada. Uma falha simulada ao carregar o worker retornou HTTP 503.
Após restaurar o arquivo, um novo pedido no mesmo processo entregou
o PDF de 55 páginas.

## Pico de memória do worker de PDF — 01/12/2026

O worker usa 32 MiB como limite para a geração jovem do V8, a área
de objetos recém-criados. O V8 continua dimensionando o restante do
heap de acordo com o relatório. Na sonda de ADM, o maior valor de
`heapTotal` amostrado no worker caiu de 185,1 para 90,8 MiB.

O ensaio de produção repetiu o protocolo da seção anterior, com os
mesmos arquivos fictícios e os mesmos recortes. A página 2 e o ZIP
usam ADM, ATIVO, 2026.2, com os PNGs do ZIP regenerados em cada
rodada. As setas comparam a versão anterior do worker à versão
com o ajuste. O pico de memória foi medido no processo Next.js
inteiro, incluindo o worker.

### ADM, PDF de 55 páginas

50 pedidos por fluxo em cada condição.

| Fluxo | P95 isolado (ms) | P95 simultâneo (ms) | P95 simultâneo até o primeiro byte (ms) |
| :-- | --: | --: | --: |
| Página 2 | 76,1 → 67,0 | 298,3 → 329,1 | 82,4 → 64,8 |
| ZIP de Carga Horária | 542,2 → 487,7 | 683,6 → 702,8 | 680,6 → 699,0 |
| PDF consolidado | 431,3 → 418,8 | 886,2 → 980,6 | 884,1 → 978,2 |

| Pico de memória (MiB) | Isolado | Simultâneo |
| :-- | --: | --: |
| Residente | 620,8 → 517,9 | 643,7 → 525,1 |
| Privada | 806,2 → 720,8 | 819,4 → 692,9 |

Foram zero erros em 150 pedidos em cada condição. No ensaio
simultâneo, o pico residente caiu 18,4%. O P95 total da página
e do ZIP subiu 30,8 ms e 19,2 ms em relação ao worker anterior.
Ambos ficaram abaixo da versão que renderizava o PDF na rota,
com P95 de 773,6 e 850,4 ms, respectivamente.

### Consolidado geral, PDF de 1.459 páginas

Oito pedidos por fluxo em cada condição. O P95 corresponde ao maior
tempo observado nesse tamanho de amostra.

| Fluxo | P95 isolado (ms) | P95 simultâneo (ms) | P95 simultâneo até o primeiro byte (ms) |
| :-- | --: | --: | --: |
| Página 2 | 95,0 → 83,6 | 536,5 → 368,7 | 402,9 → 342,3 |
| ZIP de Carga Horária | 622,4 → 702,6 | 1.011,9 → 697,3 | 1.010,3 → 695,5 |
| PDF consolidado | 10.317,7 → 8.616,5 | 8.479,0 → 8.907,5 | 8.460,6 → 8.893,2 |

| Pico de memória (MiB) | Isolado | Simultâneo |
| :-- | --: | --: |
| Residente | 649,0 → 543,0 | 611,3 → 540,8 |
| Privada | 716,9 → 587,8 | 646,1 → 585,7 |

Foram zero erros em 24 pedidos em cada condição. O pico residente
simultâneo caiu 11,5%. O P95 simultâneo caiu 31,3% na paginação e
31,1% no ZIP. O P95 do PDF subiu 10,6% em ADM e 5,1% no geral
quando os três pedidos rodaram juntos.

Os 348 pedidos por versão passaram nas verificações de paginação,
nos hashes das oito entradas de cada ZIP e na contagem de páginas
de cada PDF. Foram 174 pedidos por condição, com zero erros e
zero tempos limite.

Os PDFs de 55 e 1.459 páginas ficaram idênticos byte a byte após
normalizar apenas a data de criação e o identificador do arquivo.
Passaram os 50 testes de `npm test`, `npm run check`,
`npm run build` e a verificação local via Multi-Zones com e sem
o TSV fictício de Pagantes.

## P95 do PDF consolidado com exportações simultâneas — 01/12/2026

O perfil de CPU do worker em ADM apontou a quebra de linhas do
PDFKit e a composição das fontes entre as principais etapas.
O anexo de turmas agora reaproveita a medição de cada linha ao
decidir a página e ao desenhá-la. Cada coluna guarda até 128
medições durante o relatório. As células que cabem em uma linha
são desenhadas diretamente. Textos com quebra ou hifenização
continuam usando a composição do PDFKit.

A primeira versão do ajuste chegou a 656,9 MiB no consolidado
geral simultâneo. A versão seguinte copia os fragmentos conforme
o PDFKit os entrega, em um buffer que cresce com o documento.
Também devolve o controle ao loop de eventos a cada 64 páginas
do anexo, permitindo liberar temporários durante relatórios longos.
Na versão final, depois de receber um PDF de 2 MiB ou mais,
o servidor encerra o worker antes de iniciar outro trabalho.
O PDF de ADM tem cerca de 367 KiB e usa o worker aquecido.

As duas versões renderizam o PDF a cada pedido e usam o limite
de 32 MiB para a geração jovem do worker. Cada versão rodou em build
de produção nas duas condições. Os arquivos fictícios, recortes e
aquecimento seguiram a seção anterior. A paginação e o ZIP usam
ADM, ATIVO, 2026.2, com os PNGs do ZIP regenerados em cada rodada.

A comparação byte a byte confirmou os PDFs de 55 e 1.459 páginas
e um caso de 58 páginas em ADM com nomes longos, quebra de linha
e hífen suave. A data de criação nos metadados e o identificador
do arquivo foram normalizados.

### ADM, PDF de 55 páginas

50 pedidos por fluxo em cada condição. As setas indicam a versão
anterior do worker e a versão com o anexo otimizado.

| Fluxo | P95 isolado (ms) | P95 simultâneo (ms) | P95 simultâneo até o primeiro byte (ms) |
| :-- | --: | --: | --: |
| Página 2 | 67,0 → 63,7 | 329,1 → 451,9 | 64,8 → 72,2 |
| ZIP de Carga Horária | 487,7 → 529,1 | 702,8 → 719,5 | 699,0 → 717,7 |
| PDF consolidado | 418,8 → 366,3 | 980,6 → 921,1 | 978,2 → 919,0 |

| Pico de memória (MiB) | Isolado | Simultâneo |
| :-- | --: | --: |
| Residente | 517,9 → 525,8 | 525,1 → 533,4 |
| Privada | 720,8 → 707,1 | 692,9 → 707,2 |

O P95 simultâneo do PDF caiu 6,1%. A mediana da página passou
de 141,0 para 111,9 ms, enquanto o P95 subiu 122,8 ms. O P95
do ZIP subiu 16,7 ms. O pico residente simultâneo subiu 1,6%
e ficou 110,3 MiB abaixo do worker anterior ao limite de 32 MiB.
Os P95 da página e do ZIP ficaram abaixo dos 773,6 e 850,4 ms
da versão que renderizava o PDF na rota. Foram zero erros nos
150 pedidos de cada condição.

### Consolidado geral, PDF de 1.459 páginas

Oito pedidos por fluxo em cada condição. O P95 corresponde ao
maior tempo observado nesse tamanho de amostra.

| Fluxo | P95 isolado (ms) | P95 simultâneo (ms) | P95 simultâneo até o primeiro byte (ms) |
| :-- | --: | --: | --: |
| Página 2 | 83,6 → 61,3 | 368,7 → 410,0 | 342,3 → 346,3 |
| ZIP de Carga Horária | 702,6 → 557,5 | 697,3 → 673,3 | 695,5 → 669,2 |
| PDF consolidado | 8.616,5 → 5.796,4 | 8.907,5 → 7.310,9 | 8.893,2 → 7.295,9 |

| Pico de memória (MiB) | Isolado | Simultâneo |
| :-- | --: | --: |
| Residente | 543,0 → 465,3 | 540,8 → 510,3 |
| Privada | 587,8 → 527,0 | 585,7 → 614,0 |

O P95 simultâneo do PDF caiu 17,9% e o pico residente simultâneo
caiu 5,6%. O pico privado simultâneo subiu 4,8% e o P95 total
da página subiu 41,3 ms. O P95 do primeiro byte da página passou
de 342,3 para 346,3 ms. Foram zero erros nos 24 pedidos de cada
condição.

### Repetição simultânea antes da reciclagem do worker

Cada recorte rodou em quatro processos novos, dois por versão,
na ordem anterior, revisada, revisada, anterior. A repetição
usou as mesmas URLs, os mesmos dados e a regeneração dos PNGs.
Nesta etapa, a rodada principal da versão revisada tinha P95
simultâneo de 700,5 ms no PDF, 281,9 ms na página e 595,7 ms no
ZIP de ADM. A tabela combina essa série com a repetição.

| ADM, P95 simultâneo (ms) | Repetição, 50 pedidos por fluxo | Dois ensaios, 100 pedidos por fluxo |
| :-- | --: | --: |
| Página 2 | 316,7 → 311,6 | 316,7 → 302,1 |
| ZIP de Carga Horária | 602,5 → 782,1 | 676,2 → 647,4 |
| PDF consolidado | 711,5 → 909,9 | 803,2 → 744,7 |

Os três PDFs mais lentos da versão revisada na repetição de ADM
ocorreram nas mesmas rodadas que os três ZIPs mais lentos. No
conjunto de 100 pedidos por fluxo e versão, o P95 do PDF caiu
7,3%. O maior pico residente simultâneo nos dois ensaios de ADM
foi de 534,9 → 531,4 MiB e o privado foi de 702,0 → 720,4 MiB.

No consolidado geral, o P95 do PDF passou de 9,03 para 5,76 s
na repetição. O pico residente passou de 527,0 para 606,3 MiB.
Essa repetição motivou encerrar o worker após PDFs grandes.

### Conferência da versão final

Os 348 pedidos de cada versão passaram sem erros ou tempos
limite. A conferência exigiu o recorte e a página esperados, os
hashes das oito entradas de cada ZIP e a contagem de páginas de
cada PDF. Passaram `npm test` com 50 testes, `npm run check`,
`npm run build` e a verificação via Multi-Zones com e sem o TSV
fictício de Pagantes.
