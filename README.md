# Ambiente de Análises Acadêmicas da VRAC

A aplicação principal está em Next.js, na pasta `web/`. Ela reúne análises de
docentes, carga horária, alunos e bolsas, com exportações em CSV, PNG, PDF e ZIP.

## Executar com dados fictícios

Com Docker em modo de containers Linux, abra o PowerShell na raiz do
repositório. Aponte para a pasta externa com as amostras fictícias e suba o Compose.

```powershell
$env:VRAC_FIXTURES_DIR = 'C:\caminho\amostras-ficticias'
docker compose -f web/compose.synthetic.yaml up --build
```

A aplicação abre em [http://127.0.0.1:8080/vrac](http://127.0.0.1:8080/vrac).
O endpoint de saúde é [`/saude`](http://127.0.0.1:8080/saude).

- [Guia do Next.js](web/README.md) com o formato das amostras, a execução local, os testes e a configuração do SSO.
- [Documentação do projeto](docs/README.md) com o catálogo de análises, as referências e o histórico.
- [Estado da entrega](docs/STATUS.md) com a validação do container e as pendências da DSI.

## Versão Streamlit

A branch `codex/streamlit-legado` preserva a versão anterior e suas instruções de execução.
