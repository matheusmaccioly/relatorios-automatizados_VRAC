# Desempenho do cache no Next.js

Medição local em 30/11/2026, com dados fictícios. A versão histórica
disponível também antecede a paginação e o carregamento sob demanda de
turmas. Para medir o efeito do cache, usei a mesma build de produção em
dois processos, com cache ligado e com cache desligado. O modo sem cache
relê o arquivo, prepara os filtros e calcula o recorte a cada pedido.
A comparação histórica foi assim reconstruída de forma controlada.

## Resultados

Os tempos estão em milissegundos, do envio da requisição HTTP local até
o recebimento do corpo completo. Cada célula mostra a mediana **sem
cache → com cache**. Histórico e Bolsas têm travessão na coluna de
paginação porque a interface dessas análises não troca de página.

### Arquivos fictícios originais

| Análise | Primeira consulta | Página 2 | CSV | ZIP | PDF |
| :-- | --: | --: | --: | --: | --: |
| Panorama docente | 17,5 → 15,1 | 14,3 → 13,5 | 4,4 → 3,8 | 421,5 → 421,7 | 969,7 → 977,1 |
| Comparação de Docentes | 16,9 → 16,1 | 15,5 → 14,2 | 4,7 → 3,7 | 229,0 → 240,0 | 993,0 → 977,1 |
| Carga Horária | 23,3 → 23,4 | 20,8 → 19,8 | 5,9 → 4,3 | 560,4 → 547,7 | 1.080,0 → 1.075,0 |
| Histórico de Docentes | 21,5 → 23,2 | — | 5,5 → 4,1 | 231,9 → 232,4 | 939,9 → 969,1 |
| Gratificações | 16,9 → 16,3 | 15,9 → 14,7 | 5,1 → 4,1 | 98,1 → 92,4 | 943,2 → 932,7 |
| Análise Geral de Alunos | 20,2 → 20,7 | 19,6 → 19,2 | 4,9 → 4,0 | 370,6 → 347,8 | 969,7 → 968,9 |
| Bolsas | 13,1 → 14,3 | — | 5,0 → 3,8 | 103,1 → 98,8 | 950,3 → 972,3 |
| Pagantes × Bolsistas | 22,0 → 22,5 | 20,6 → 20,1 | 4,9 → 3,9 | 192,5 → 182,3 | 968,5 → 968,2 |

### Arquivos fictícios ampliados

| Análise | Primeira consulta | Página 2 | CSV | ZIP | PDF |
| :-- | --: | --: | --: | --: | --: |
| Panorama docente | 51,3 → 52,9 | 43,7 → 13,4 | 35,5 → 3,6 | 455,7 → 444,4 | 1.013,3 → 1.024,0 |
| Comparação de Docentes | 52,9 → 50,0 | 43,8 → 15,5 | 34,3 → 3,5 | 272,0 → 234,4 | 1.043,3 → 985,8 |
| Carga Horária | 59,9 → 68,5 | 51,8 → 18,0 | 42,6 → 3,9 | 622,0 → 559,9 | 1.160,8 → 1.116,4 |
| Histórico de Docentes | 43,0 → 48,2 | — | 26,1 → 3,7 | 258,9 → 225,1 | 1.021,6 → 993,4 |
| Gratificações | 62,7 → 65,6 | 53,4 → 14,3 | 41,7 → 3,8 | 126,3 → 90,9 | 992,5 → 973,6 |
| Análise Geral de Alunos | 48,3 → 55,4 | 52,5 → 17,6 | 34,1 → 3,9 | 394,5 → 366,6 | 1.032,1 → 987,1 |
| Bolsas | 59,6 → 66,0 | — | 42,0 → 4,2 | 134,4 → 94,7 | 1.017,0 → 988,7 |
| Pagantes × Bolsistas | 25,0 → 25,5 | 22,0 → 19,7 | 5,1 → 4,1 | 194,1 → 190,1 | 1.041,9 → 1.016,1 |

O cenário ampliado acrescentou registros fictícios fora dos recortes
medidos. Os cinco JSONs passaram de cerca de 11–33 kB para 2,5–2,6 MB
cada. O TSV de Pagantes ficou igual nos dois cenários. O recorte
consultado, o conteúdo dos CSVs e as tabelas dos ZIPs foram conferidos
por contagem e hash. Nos PDFs, também foi conferido o número de páginas.

## Recortes

| Análise | Filtros usados | CSV cronometrado |
| :-- | :-- | :-- |
| Panorama docente | Situação ATIVO | 60 linhas de composição |
| Comparação de Docentes | Situação ATIVO, Grupo A PROF PRINCIPAL, Grupo B todos | 30 departamentos |
| Carga Horária | ADM, ATIVO, 2026.2 | 60 vínculos |
| Histórico de Docentes | ADM, 2024.1 a 2027.2 | 8 semestres e 48 competências |
| Gratificações | ADM, ATIVO, 2026.1 a 2026.2 | 60 lançamentos |
| Análise Geral de Alunos | ADM, 2026.1 a 2026.2, curso e nível padrões | 60 linhas de séries por curso |
| Bolsas | ADM, 2026.2 | 30 linhas por curso e forma de ingresso |
| Pagantes × Bolsistas | TODOS, 2012.1 a 2026.2 | 30 semestres de matriculados |

## Como foi medido

- A primeira consulta foi feita com o processo já aquecido e o cache do
  recorte vazio. A data de modificação da cópia de teste mudou antes de
  cada par de requisições, com os mesmos bytes na fonte. Assim, cada
  primeira consulta com cache ligado precisou ler e calcular o recorte.
- A página 2 e as exportações foram solicitadas depois de abrir o
  recorte. Os dois modos receberam as mesmas URLs em sequência, com
  alternância de ordem e rotação das análises entre as rodadas. Cada
  cenário teve 20 pares para primeira consulta, página 2 e CSV e 6 para
  ZIP e PDF.
- A medição inclui a renderização no servidor, a geração dos arquivos,
  a compressão e a transferência em loopback. Os resultados descrevem
  a execução local por arquivo. As diferenças pequenas entre rodadas
  devem ser lidas considerando a variação normal dos tempos nesse
  ambiente.

## Leitura dos resultados

- A primeira consulta variou nos dois sentidos. Com os JSONs
  ampliados, o maior acréscimo na mediana foi de 8,6 ms na Carga Horária.
  A primeira consulta ainda lê o arquivo e calcula o recorte.
- Nos cinco recortes paginados que usam JSON ampliado, a página 2
  ficou de 65% a 73% mais rápida pela mediana. O CSV ficou de 86% a
  91% mais rápido nas sete análises que usam esses JSONs. No cenário
  original, o ganho por CSV foi de cerca de 0,6 a 1,6 ms.
- O ganho nos ZIPs variou por análise. Com a fonte ampliada, o ZIP de
  Bolsas caiu de 134,4 para 94,7 ms e o de Gratificações de 126,3 para
  90,9 ms. Os PDFs permaneceram perto de 1 s. ZIP e PDF continuam
  gerando os arquivos a cada pedido.

## Ambiente e conferência

Windows com quatro CPUs lógicas disponíveis, Node.js 24.22.1 e
Next.js 16.4.6. A preparação para o ensaio incluiu uma build de produção e a
conferência do código copiado contra o projeto, com a opção de desligar
o cache aplicada apenas à cópia de medição. Foram registradas e
conferidas 2.144 respostas válidas.
