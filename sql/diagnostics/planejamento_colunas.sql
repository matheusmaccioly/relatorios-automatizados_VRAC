-- Executar na conexão institucional autorizada para identificar a carga da disciplina.
-- Retorna somente nomes e tipos de colunas da view.
DECLARE @planejamento sysname = N'dbo.V_PLANEJAMENTO';

SELECT
    c.name AS coluna,
    TYPE_NAME(c.user_type_id) AS tipo,
    c.is_nullable AS aceita_nulo
FROM sys.columns AS c
WHERE c.object_id = OBJECT_ID(@planejamento, N'V')
ORDER BY c.column_id;
