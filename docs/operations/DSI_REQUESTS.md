# Solicitações para DSI e DBA

Preparado em 26/10/2026 para encaminhamento por Matheus. **Nenhuma solicitação foi enviada por esta documentação e nenhum item foi aprovado ou provisionado nesta sessão.** A fase 0 pode continuar com dados sintéticos enquanto as respostas são obtidas.

## Preparação da entrega à DSI — 01/12/2026

Caio informou a aprovação de acesso pelo Gustavo e a solicitação de um
endereço ao RDC com acesso restrito à rede PUC-Rio. A entrega do EP é a
aplicação Next.js preparada para testes. A DSI opera o container e os
pipelines na LIUXIAO, configura o ambiente e disponibiliza o endereço e
as views.

- O Portal Administrativo autentica o usuário pelo SSO institucional.
  A aplicação usa a identidade validada pelo SSO para aplicar permissões
  por departamento em páginas, consultas, caches e exportações.
- A LIUXIAO é a única origem institucional da aplicação. A conta de
  serviço tem somente leitura nas views aprovadas e a projeção contém
  apenas as colunas necessárias. CPF e matrículas usam os identificadores
  pseudonimizados definidos para as views. O desenvolvimento usa
  `dashboard-vrac-dados-ficticios`.
- O aplicativo recebe configuração por variáveis de ambiente, escuta
  em uma porta, responde em `/saude` e escreve logs na saída padrão.
  Persistência em disco, se necessária, usa o volume definido pela DSI.

O repositório `painel-indicadores`, no projeto Indicadores, é a referência
para o contrato de sessão e logout do SSO, a resposta de `/saude` e as
variáveis de ambiente. A aprovação de acesso foi informada por e-mail.
Provisionamento, contrato das views, permissões por departamento e
homologação do fluxo seguem para conferência com o EP e a DSI.

## Informações e decisões necessárias

| ID | Solicitação | Responsável esperado | Critério de resposta |
|---|---|---|---|
| INF-01 | Ambiente para homologação e piloto interno | DSI | Servidor/VM/container permitido, sistema operacional, recursos, proprietário e rotina de atualização definidos |
| INF-02 | Endereço e acesso HTTPS | DSI | DNS, certificado, renovação, proxy e suporte às conexões da interface definidos; porta direta da aplicação restrita |
| INF-03 | Rede e conectividade autorizada | DSI + DBA | Rede/VPN, destinos, portas e política de saída necessários informados por canal aprovado; sem varredura de rede |
| IAM-01 | Contrato do SSO do Portal Administrativo | DSI + EP | Referência do Painel de Indicadores, parâmetros operacionais, identidade entregue à aplicação, sessão, logout e expiração |
| IAM-02 | Política de autorização | DSI + responsável pelo piloto + Talita | Identidades/grupos, departamentos, análises e níveis de detalhe permitidos; negar por padrão; domínio de e-mail isolado não libera acesso |
| DB-01 | Completar o contrato de leitura da LIUXIAO | DBA + Matheus | Registrar a porta, o banco, as views e colunas autorizadas, a granularidade e a confirmação de somente leitura. A referência de 28/10 a KAPPA fica no histórico de acesso |
| DB-02 | Conta técnica independente da conta pessoal | DBA + DSI | Identidade de serviço e somente leitura nas fontes aprovadas, com comprovação administrativa do escopo; sem teste de escrita |
| DB-03 | Fontes e metadados permitidos | DBA + responsável pelas fontes | Lista delimitada de bancos/schemas/objetos, granularidade permitida e regras de divulgação de metadados ao desenvolvimento |
| DB-04 | TLS e certificados | DSI + DBA | Cadeia confiável, nomes válidos, instalação e renovação definidos; não aceitar certificado arbitrário nem desativar criptografia |
| DB-05 | Orçamento e comportamento das consultas | DBA + Matheus | Limites de tempo, volume, concorrência e horários; procedimento para falha e revisão de desempenho |
| SEC-01 | Segredos e rotação | DSI | Mecanismo fora do Git e do workspace do agente, acesso do serviço, troca e revogação definidos; valores não devem ser enviados no chat |
| SEC-02 | Homologação de segurança e exposição | DSI + responsável pelo piloto | Critérios e responsáveis para liberar dados reais, testes de acesso negado e isolamento de sessões acordados |
| OPS-01 | Persistência operacional e retenção | DSI + Matheus | Decisão sobre SQLite ou alternativa, armazenamento de feedback/metadados, prazos, exclusão, backup e restauração; sem réplica acadêmica por conveniência |
| OPS-02 | Operação e suporte | DSI + responsável pelo piloto | Operador, canal de incidentes, logs mínimos, atualização, retorno à versão anterior e responsáveis por certificado/credenciais |
| GOV-01 | Uso do repositório e material de desenvolvimento | Matheus + responsável institucional | Repositório privado autorizado e política de uso de agentes/compartilhamento sanitizado confirmados |

A documentação versionada não deve conter senhas, connection strings reais, identidades pessoais, dumps ou endereços internos sem autorização. Respostas sensíveis ficam no canal institucional aprovado; trazer ao projeto apenas o resumo sanitizado necessário.

## Sequência de validação

1. Desde a fase 0, Matheus encaminha infraestrutura, login, conta técnica e fontes permitidas. Não há envio automático pelo agente.
2. Na fase 1, o DBA delimita o inventário; Matheus executa o diagnóstico no ambiente autorizado e registra apenas a evidência sanitizada aprovada.
3. Antes da fase 6, concluir autenticação, escopos, conta de serviço, TLS, sessão, exportações e retenção. Autenticar uma identidade não concede autorização ampla.
4. Antes de publicar, obter autorização explícita do responsável, concluir homologação e definir operador, suporte e recuperação.

## Registro de resposta

Para cada ID, registrar situação (pendente, em análise ou aprovado),
data, responsável, decisão e referência à evidência permitida. Os estados
iniciais de outubro eram pendentes. A aprovação de acesso registrada
acima faz parte da preparação da entrega e cada requisito de operação
tem sua própria conferência.

Consulte as [questões abertas](../DECISIONS.md) e os [critérios de passagem](../PLAN.md) antes de avançar.
