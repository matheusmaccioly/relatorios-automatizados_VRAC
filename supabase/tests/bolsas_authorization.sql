-- Somente cluster isolado com Auth fictício; a transação é revertida.
BEGIN;
INSERT INTO auth.users(id) VALUES ('70000000-0000-4000-8000-000000000001');
INSERT INTO auth.sessions(id,user_id) VALUES
 ('70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001');
INSERT INTO vrac_alunos.acessos VALUES ('70000000-0000-4000-8000-000000000001','ADM');
INSERT INTO vrac_alunos.cargas
 (id,liberada,periodo_inicio,periodo_fim,linhas,hash_conteudo,encoding,marcador_nulo,ajustes_individuais_informados)
VALUES ('70000000-0000-4000-8000-000000000003',true,20262,20262,1,repeat('a',64),'utf-8-sig','NULL',0);
INSERT INTO vrac_bolsas.cargas VALUES ('70000000-0000-4000-8000-000000000004',20262,repeat('b',64),false);
INSERT INTO vrac_bolsas.matriculas VALUES
 ('70000000-0000-4000-8000-000000000004','70000000-0000-4000-8000-000000000005','ADM'),
 ('70000000-0000-4000-8000-000000000004','70000000-0000-4000-8000-000000000006','ADM'),
 ('70000000-0000-4000-8000-000000000004','70000000-0000-4000-8000-000000000007','INF');
INSERT INTO vrac_bolsas.populacao
SELECT carga, row_number() OVER (ORDER BY aluno), aluno, '["A","H"]', '["A","H"]',
 '{"forma_ingresso":"Fictícia","centro":null}', 'A','Curso A','H','Habilitação A','Graduação','Bacharelado'
FROM vrac_bolsas.matriculas WHERE carga = '70000000-0000-4000-8000-000000000004';
INSERT INTO vrac_bolsas.movimentos VALUES
 ('70000000-0000-4000-8000-000000000004',1,'70000000-0000-4000-8000-000000000005',7,'Setor A','Grupo A','Tipo A',0),
 ('70000000-0000-4000-8000-000000000004',2,'70000000-0000-4000-8000-000000000005',7,'Setor A','Grupo A','Tipo A',0),
 ('70000000-0000-4000-8000-000000000004',3,'70000000-0000-4000-8000-000000000005',8,'Setor B','Grupo A','Tipo B',NULL),
 ('70000000-0000-4000-8000-000000000004',4,'70000000-0000-4000-8000-000000000007',9,'Restrito','Restrito','Restrito',50);

SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.vrac_bolsas_correntes('opcoes'); RAISE EXCEPTION 'anon acessou bolsas';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"70000000-0000-4000-8000-000000000001","session_id":"70000000-0000-4000-8000-000000000002","is_anonymous":false}', true);
DO $$ BEGIN
 IF public.vrac_bolsas_correntes('opcoes') IS NOT NULL THEN RAISE EXCEPTION 'Lote bloqueado apareceu'; END IF;
END $$;
RESET ROLE;
UPDATE vrac_bolsas.cargas SET publicada = true WHERE id = '70000000-0000-4000-8000-000000000004';
SET LOCAL ROLE authenticated;
DO $$
DECLARE r jsonb; b uuid := '70000000-0000-4000-8000-000000000004';
BEGIN
 r := public.vrac_bolsas_correntes('opcoes');
 IF r->'departments' IS DISTINCT FROM '["ADM"]'::jsonb OR r->'months' IS DISTINCT FROM '[7,8]'::jsonb
 THEN RAISE EXCEPTION 'Escopo inicial incorreto'; END IF;
 r := public.vrac_bolsas_correntes('filtros',b,ARRAY['ADM']);
 IF r::text LIKE '%Restrito%' OR NOT r->'filters'->'setor' @> '["Setor A","Setor B"]'
 THEN RAISE EXCEPTION 'Facetas incorretas'; END IF;
 r := public.vrac_bolsas_correntes('calcular',b,ARRAY['ADM'],ARRAY[7],'{"centro":[null]}',true);
 IF NOT r @> '{"population":2,"recipients":1,"movements":2,"bands":[[0,2]],"entries":[["A","Curso A","H","Habilitação A","Fictícia",2]]}'
 OR r::text LIKE '%000000000005%' THEN RAISE EXCEPTION 'Cálculo ou forma incorretos'; END IF;
 r := public.vrac_bolsas_correntes('calcular',b,ARRAY['ADM'],ARRAY[8],'{"tipo":["Tipo B"]}');
 IF NOT r @> '{"population":2,"movements":1,"bands":[[null,1]]}' THEN RAISE EXCEPTION 'Nulo ou denominador incorreto'; END IF;
 r := public.vrac_bolsas_correntes('calcular',b,ARRAY['ADM'],'{}','{"curso":[]}');
 IF NOT r @> '{"population":0,"recipients":0,"movements":0}' THEN RAISE EXCEPTION 'Filtro vazio incorreto'; END IF;
 BEGIN PERFORM public.vrac_bolsas_correntes('calcular',b,ARRAY['ADM','INF']);
  RAISE EXCEPTION 'Escopo misto autorizado'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM * FROM vrac_bolsas.movimentos; RAISE EXCEPTION 'Seleção granular autorizada';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.vrac_bolsas_correntes('calcular',b,ARRAY['ADM'],'{}','{"aluno":[]}');
  RAISE EXCEPTION 'Filtro individual autorizado'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
RESET ROLE;
DELETE FROM auth.sessions WHERE id = '70000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 BEGIN PERFORM public.vrac_bolsas_correntes('opcoes'); RAISE EXCEPTION 'Sessão revogada acessou bolsas';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
ROLLBACK;
