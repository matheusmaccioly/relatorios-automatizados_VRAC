# Documentação do projeto

## Aplicação Next.js

- [Guia do Next.js](../web/README.md) para executar com dados fictícios, configurar SSO e testar o container.
- [Estado da entrega](STATUS.md) com as verificações da versão atual.
- [Integração com a DSI](operations/DSI_REQUESTS.md#preparação-da-entrega-à-dsi--01122026).

Os roteiros operacionais do Streamlit são referências históricas. Para executá-los, use a branch `codex/streamlit-legado`.

## Contexto e desenvolvimento

- [Contexto](PROJECT_CONTEXT.md): objetivo, escopo e evidências disponíveis.
- [Plano](PLAN.md): fases, critérios de passagem e pendências.
- [Próximos passos](PROXIMOS_PASSOS.md): pendências, responsáveis e perguntas para avançar à primeira análise.
- [Arquitetura](ARCHITECTURE.md): estrutura técnica e responsabilidades.
- [Catálogo de análises](ANALYSIS_CATALOG.md): definições, contratos, comparação e decisões humanas.
- [Decisões](DECISIONS.md): decisões adotadas e questões abertas.
- [Estado da entrega](STATUS.md): mudanças, verificações e limites efetivos.

## Uso e operação

- [Análises sintéticas R01–R06](guides/ANALISES_SINTETICAS.md): calcular os roteiros, escolher filtros e baixar tabelas, gráficos e pacote completo.
- [Prompt 4a · matrículas](guides/PROMPT4A_MATRICULAS.md): conciliação R06, correções, limites, rotina PostgreSQL e aceite de Matheus; 4a sintética concluída.
- [Prompt 4b · carga horária](guides/PROMPT4B_CARGA.md): conferência offline, limites e rotina PostgreSQL pendente.
- [Prévia da aplicação](guides/PREVIEW.md): roteiro de conferência da demonstração sintética.
- [Configurar KAPPA/PUC_OLAP](operations/CONFIGURAR_KAPPA.md): modelo preparado para a etapa final e deploy; não executar agora (D-028).
- [PostgreSQL sintético](operations/SYNTHETIC_POSTGRES.md): gerar e executar a base local de desenvolvimento sem extrair dados reais.
- [Diagnóstico e descoberta do banco](operations/DATABASE_DISCOVERY.md): execução manual institucional reservada à etapa final e deploy.
- [Dicionário sanitizado](operations/SANITIZED_DATA_DICTIONARY.md): evidência institucional futura; mapa lógico/sintético pode avançar sem esse retorno.
- [Solicitações para a DSI](operations/DSI_REQUESTS.md): infraestrutura, acessos e operação.

## Branding e referências

- [Materiais de branding da PUC-Rio](../assets/branding/README.md): onde adicionar marcas,
  ícones, fontes, paleta, manuais e templates; identidade obrigatória para o sistema.
- [Guia original de desenvolvimento](references/Guia_Desenvolvimento_VRAC_Codex.md):
  conteúdo original preservado, incluindo os prompts por fase.
- [Instruções permanentes](../AGENTS.md): regras para manutenção e desenvolvimento.

A documentação semântica fornecida por Matheus e seu mapeamento detalhado são referências
internas locais, excluídas do Git e do contexto Docker. A síntese, as variantes e suas
limitações estão no [catálogo](ANALYSIS_CATALOG.md); não há dependência desses arquivos
locais para instalar, testar ou carregar o catálogo.

## Roteiros internos das análises

O [mapa lógico/sintético R01–R06](operations/SYNTHETIC_SOURCE_MAP.md) é versionável:
registra contratos neutros, granularidades, chaves, campos, unidades e evidências,
sem incorporar a expansão local para nomes internos. Fontes institucionais pendentes
permanecem no modelo de dicionário separado.

A especificação detalhada de 28/10/2026 está disponível localmente em
[Roteiros de análise de docentes e alunos](ROTEIROS_ANALISES_VRAC.local.md), com
[inventário das páginas e visuais](EVIDENCIAS_PAINEIS_VRAC.local.json). Cobre seis
roteiros, filtros, regras, resultados, decisões e casos de aceite futuros. Ambos
contêm metadados internos e estão excluídos do Git e do contexto Docker; os links
só funcionam no ambiente em que esses arquivos foram gerados. O aplicativo e seus
testes não dependem desses arquivos. Compartilhamento externo exige liberação específica.
