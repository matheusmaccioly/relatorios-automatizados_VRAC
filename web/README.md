# Ambiente de Análises Acadêmicas em Next.js

A primeira tela de Docentes consulta a composição do cadastro fictício. O total
conta matrículas funcionais distintas no recorte. A tabela e o CSV exibem
contagens distintas por centro, departamento e quadro. A situação inicial é
`ATIVO`; o filtro permite selecionar todas as situações. O mapeamento de
centros segue o cadastro do Streamlit. Departamentos sem correspondência
aparecem como “Centro não informado”.

Em `/vrac/docentes/comparacao`, selecione quadros e categorias funcionais
para comparar dois grupos por departamento. A participação é calculada
quando um grupo está contido no outro e a base é maior que zero. A amostra
do Caio traz `PRINCIPAL`, enquanto a regra do painel define QP pelo valor
`PROF PRINCIPAL`. Na amostra, escolha o quadro desejado no formulário.

## Executar a demonstração completa

Em PowerShell, a partir da pasta `web`, use os caminhos dos arquivos
fictícios do lote `ce22d45`. Se você recebeu os cinco arquivos na pasta
Downloads, pode iniciar a demonstração com estes comandos.

```powershell
npm.cmd ci
$vracAmostras = Join-Path $env:USERPROFILE 'Downloads'
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:VRAC_DATA_MODE = 'synthetic-file'
$env:VRAC_SYNTHETIC_FACULTY_FILE = Join-Path $vracAmostras 'vrac-amostra-docentes-ce22d45.json'
$env:VRAC_SYNTHETIC_HISTORY_FILE = Join-Path $vracAmostras 'vrac-amostra-historico-ce22d45.json'
$env:VRAC_SYNTHETIC_FUNCTIONS_FILE = Join-Path $vracAmostras 'vrac-amostra-gratificacoes-ce22d45.json'
$env:VRAC_SYNTHETIC_WORKLOAD_FILE = Join-Path $vracAmostras 'vrac-amostra-carga-horaria-ce22d45.json'
$env:VRAC_SYNTHETIC_STUDENTS_FILE = Join-Path $vracAmostras 'vrac-amostra-alunos-ce22d45.json'
npm.cmd run dev
```

Abra o [Início do VRAC](http://127.0.0.1:3000/vrac). O relatório completo
usa os filtros iniciais das análises, inclui o anexo de turmas e indica
as fontes ausentes. O ZIP traz CSVs, PNGs de resumo e o contexto do recorte.
Cada página de análise oferece exportações do próprio recorte.

Use **Aplicar filtros** para recalcular e ir direto aos resultados. Confira
em **Filtros aplicados** o recorte que vale para a tabela e o download.
**Restaurar padrão** volta à seleção inicial da análise. Em Alunos, os
campos menos usados ficam em **Mais filtros**.

Para gerar a amostra de Alunos a partir do arquivo fictício do Caio:

```powershell
node scripts/extract-student-sample.mjs 'C:\caminho\dados-ficticios.sql' 'C:\caminho\vrac-amostra-alunos-ce22d45.json'
```

A análise de bolsas usa o semestre acadêmico (janeiro a junho ou julho
a dezembro). No recorte completo de 2026.2, a base fictícia contém 36
matrículas elegíveis, 12 com bolsa e 36 movimentos entre elas. Os movimentos
filtrados por competência, setor e tipo alteram apenas o numerador. Na
Análise Geral, Formados aguarda confirmação da equivalência de FO com a
regra FR/TD. A projeção de cadastro usa apenas o identificador fictício e
o ingresso.

**Pagantes × Bolsistas** lê o TSV agregado no mesmo formato do Streamlit,
incluindo o formato por curso quando os totais conciliam. Para usar um
extrato fictício adequado, informe seu caminho absoluto em
`VRAC_SYNTHETIC_PAYMENTS_FILE`. A base do Caio ainda carece desse extrato.

## Executar apenas Docentes com arquivo local

Use um arquivo JSON com uma lista de registros fictícios. Cada registro tem
`departamento`, `quadro`, `situacao`, `categoria` e `vinculoId`. Os códigos
de vínculo devem seguir o formato `fixture-link-1` e preservar vínculos
iguais entre registros. Guarde o arquivo fora do repositório.

```powershell
npm.cmd ci
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:VRAC_DATA_MODE = 'synthetic-file'
$env:VRAC_SYNTHETIC_FACULTY_FILE = 'C:\caminho\vrac-amostra-docentes-ce22d45.json'
npm.cmd run dev
```

Abra [Panorama docente](http://127.0.0.1:3000/vrac/docentes) ou
[Comparação de Docentes](http://127.0.0.1:3000/vrac/docentes/comparacao).

Para consultar também o [Histórico de Docentes](http://127.0.0.1:3000/vrac/docentes/historico),
defina a variável abaixo antes de iniciar o Next.js.

```powershell
$env:VRAC_SYNTHETIC_HISTORY_FILE = 'C:\caminho\vrac-amostra-historico-ce22d45.json'
```

O histórico aceita uma lista JSON com `departamento`, `competencia` (AAAA-MM),
`pessoaId` (código sintético no formato `fixture-person-1` ou nulo), `quadro`,
`categoria`, `situacao`, `lote` e `afastamento`. O departamento é o da folha
e o cargo é o vigente na competência. Na amostra do Caio, a cobertura é de
janeiro a outubro de 2026. Todas as folhas estão no lote 1. Os lotes aceitos
são 3, 4 e 7, então os meses presentes têm zero elegível e novembro e dezembro
aparecem como “Sem dados”. O CSV usa campos vazios para competências ausentes.
O total semestral conta pessoas distintas no período inteiro.

Para abrir [Gratificações e funções](http://127.0.0.1:3000/vrac/docentes/gratificacoes),
defina a variável abaixo antes de iniciar o Next.js.

```powershell
$env:VRAC_SYNTHETIC_FUNCTIONS_FILE = 'C:\caminho\vrac-amostra-gratificacoes-ce22d45.json'
```

O arquivo de gratificações contém `cadastro` e `gratificacoes`. O cadastro
usa os campos da amostra de Docentes e acrescenta `duplaFuncao`. Cada
gratificação traz `vinculoId`, `competencia` (AAAA-MM), `distribuicao`,
`gratificacao` e `papel`. A tela usa o departamento de alocação para
filtrar. O departamento de distribuição aparece em coluna própria. No
recorte inicial de ativos, são 7 vínculos com gratificação, 70 registros e
2 vínculos com dupla função no cadastro atual. A amostra contém lançamentos
de folha e o cadastro. Atos e datas de vigência de funções seguem pendentes
de fonte autorizada.

Para abrir [Carga horária dos docentes](http://127.0.0.1:3000/vrac/docentes/carga-horaria),
defina a variável abaixo antes de iniciar o Next.js.

```powershell
$env:VRAC_SYNTHETIC_WORKLOAD_FILE = 'C:\caminho\vrac-amostra-carga-horaria-ce22d45.json'
```

A amostra reúne `cadastro`, `horas` e `turmas`, ligados por vínculo
fictício e, nas duas últimas listas, por semestre. Horas Reais e CH Contratada
vêm de `V_HORAS_REAIS_PROF`. O Planejamento fornece separadamente créditos,
CH Real na disciplina e vagas ocupadas. O indicador segue os limites do
Streamlit e informa quando o rótulo do quadro carece de regra. A unidade
e as faixas da amostra ainda precisam de conferência institucional. Em
ADM, no semestre 2026.2, são 6 vínculos ativos e 2.036 Horas Reais na
fonte. A tela exporta CSV de docentes e CSV de turmas para o mesmo recorte.

## Banco fictício local

1. No SQL Server 2022 local, carregue `schema.sql` e `dados-ficticios.sql` do
   repositório `dashboard-vrac-dados-ficticios`, nessa ordem e em UTF-8. Para
   Docker, siga o guia do Caio com o mapeamento da porta restrito ao loopback,
   por exemplo `127.0.0.1:1433:1433`.
2. Com o administrador da instância fictícia, crie um login SQL local e associe
   a ele um usuário em `PUC_OLAP`. Se o usuário for `vrac_docentes_leitura`,
   conceda somente a leitura da view usada pela tela.

   ```sql
   USE PUC_OLAP;
   GRANT SELECT ON OBJECT::vrac.vw_docentes_cadastro
       (departamento_alocacao, quadro, situacao, vinculo_id, categoria)
       TO [vrac_docentes_leitura];
   ```

   A comparação usa `categoria`. Para testar a restrição de acesso,
   use uma coluna fora da concessão, como descrito no roteiro abaixo.

3. Configure TLS com um certificado válido para `localhost`. A aplicação usa
   criptografia e valida a cadeia do certificado. Se essa cadeia for privada,
   informe a CA em `NODE_EXTRA_CA_CERTS` com o caminho absoluto do arquivo PEM,
   fora do repositório. [TLS em contêineres SQL Server](https://learn.microsoft.com/en-us/sql/linux/containers/security?view=sql-server-ver17)

## Executar no Windows

Com Node.js 22 ou superior, execute no PowerShell a partir da pasta `web`.

```powershell
npm.cmd ci
$env:NEXT_TELEMETRY_DISABLED = '1'
$env:VRAC_DATA_MODE = 'synthetic'
$env:VRAC_SQL_PORT = '1433'
$vracCredential = Get-Credential -UserName 'vrac_docentes_leitura' -Message 'Banco fictício VRAC'
$env:VRAC_SQL_USER = $vracCredential.UserName
$env:VRAC_SQL_PASSWORD = $vracCredential.GetNetworkCredential().Password
try {
    npm.cmd run dev
} finally {
    Remove-Item -LiteralPath 'Env:VRAC_SQL_PASSWORD', 'Env:VRAC_SQL_USER' -ErrorAction SilentlyContinue
    Remove-Variable -Name vracCredential
}
```

Abra [Panorama docente](http://127.0.0.1:3000/vrac/docentes). O banco fica em
`localhost`, e, se a porta padrão estiver ocupada, ajuste `VRAC_SQL_PORT` ao
mapeamento local do banco fictício. O botão **Baixar CSV** segue o recorte
aplicado. No lote inicial do Caio, há 22 vínculos ativos e 24 em todas as
situações. Um erro de conexão aparece na tela.

## Verificar o código

```powershell
npm.cmd test
npm.cmd run check
npm.cmd run build
```

Os testes do módulo de composição funcionam sem banco. O build copia a marca e
as fontes já versionadas para `public/vrac/branding`.

## Validar de ponta a ponta com o SQL Server fictício

Em uma VM Windows, o host precisa expor a virtualização aninhada. Um
administrador do Windows convidado pode então habilitar o WSL com
`wsl --install --no-distribution` e reiniciar. Confira `wsl --version` antes
de instalar o Docker Desktop. [Virtualização aninhada no WSL](https://learn.microsoft.com/en-us/windows/wsl/faq#can-i-run-wsl-2-in-a-virtual-machine) · [Requisitos do Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/)

Depois de carregar os arquivos do Caio, conecte-se ao banco **fictício** com
o login de leitura, criptografia e validação do certificado habilitadas.
No SQL Server 2022, `SERVERPROPERTY('ProductMajorVersion')` deve retornar 16.
Use a view para conferir os totais esperados do lote inicial.

```sql
SELECT COUNT(DISTINCT vinculo_id) AS todos,
       COUNT(DISTINCT CASE WHEN situacao = N'ATIVO' THEN vinculo_id END) AS ativos
FROM vrac.vw_docentes_cadastro
WHERE NULLIF(TRIM(quadro), N'') IS NOT NULL
  AND UPPER(TRIM(quadro)) NOT IN (N'ADMINISTRATIVO', N'ESTAGIÁRIO', N'MONITOR');
```

| Verificação na tela | Resultado esperado |
| --- | --- |
| Recorte inicial com situação ATIVO | 22 vínculos |
| Todas as situações | 24 vínculos |
| Centro CTC e situação ATIVO | 6 vínculos, todos em INF e COMPLEMENTAR |
| CCS, ECO, PRINCIPAL e AFASTADO | 2 vínculos em uma linha |
| COMPLEMENTAR e AFASTADO | Recorte vazio |

Baixe o CSV do recorte de ECO e confira o cabeçalho `Centro;Departamento;Quadro;Vínculos`
e a linha `"CCS";"ECO";"PRINCIPAL";2` em UTF-8. Confira também que o mesmo login
recebe erro de permissão ao consultar uma coluna da view fora da concessão,
como `pessoa_id`, usando `SELECT TOP (0) pessoa_id FROM vrac.vw_docentes_cadastro`.

O desenho da zona reserva `/vrac` e seus subcaminhos para páginas, CSV e marca, e
`/vrac-static` para os arquivos compilados do Next.js. O portal de verificação
em `scripts/portal` é uma segunda aplicação Next.js e usa `rewrites` para
encaminhar esses caminhos, incluindo parâmetros de filtro e downloads.

Com os cinco arquivos fictícios configurados, execute a verificação local:

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run verify:local
```

O comando usa portas locais temporárias. Aceita, como argumento opcional,
um caminho novo para salvar o PDF de conferência. O portal institucional
depende de confirmação de rotas, rede, sessão, autorização por área e
departamento, desempenho, operação e reversão com Caio e DSI. A implantação
com dados institucionais depende também da aprovação do Gustavo,
liberação das views e aceite de Matheus e Talita.
