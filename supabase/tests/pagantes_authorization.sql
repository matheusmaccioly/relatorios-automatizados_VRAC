-- Executar em cluster isolado com Auth fictício. Os dados de teste são revertidos.
BEGIN;
INSERT INTO auth.users (id) VALUES ('75000000-0000-4000-8000-000000000001');
INSERT INTO auth.sessions (id, user_id) VALUES
 ('75000000-0000-4000-8000-000000000002','75000000-0000-4000-8000-000000000001');
INSERT INTO vrac_alunos.acessos VALUES ('75000000-0000-4000-8000-000000000001','ADM');
INSERT INTO vrac_alunos.cargas
 (id, liberada, periodo_inicio, periodo_fim, linhas, hash_conteudo,
  encoding, marcador_nulo, ajustes_individuais_informados)
VALUES ('75000000-0000-4000-8000-000000000003', true, 20261, 20261, 1,
 repeat('a',64), 'utf-8-sig', 'NULL', 0);
INSERT INTO vrac_pagantes.cargas (fingerprint, linhas) VALUES (repeat('a',64), 2);
INSERT INTO vrac_pagantes.contagens VALUES
 (repeat('a',64), 'ADM', 'Curso A', 20261, 7, NULL, 0, 7, 2, NULL, 0, 2),
 (repeat('a',64), 'INF', 'Curso B', 20261, 9, 1, 1, 7, 4, 1, 1, 2);

SET LOCAL ROLE anon;
DO $$ BEGIN
 BEGIN
  PERFORM public.vrac_pagantes_bolsistas();
  RAISE EXCEPTION 'Leitura anônima autorizada';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END; $$;
RESET ROLE;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
 '{"sub":"75000000-0000-4000-8000-000000000001","session_id":"75000000-0000-4000-8000-000000000002","is_anonymous":false}', true);
DO $$ BEGIN
 IF public.vrac_pagantes_bolsistas() IS NOT NULL THEN
  RAISE EXCEPTION 'Carga bloqueada ficou visível';
 END IF;
END; $$;
RESET ROLE;

UPDATE vrac_pagantes.cargas SET publicada = true WHERE fingerprint = repeat('a',64);
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF public.vrac_pagantes_bolsistas()->'rows'
    IS DISTINCT FROM '[["ADM","Curso A",20261,7,null,0,7,2,null,0,2]]'::jsonb THEN
  RAISE EXCEPTION 'Recorte, zero ou nulo divergente';
 END IF;
 BEGIN
  UPDATE vrac_pagantes.cargas SET publicada = false;
  RAISE EXCEPTION 'Escrita autorizada';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END; $$;
SELECT set_config('request.jwt.claims',
 '{"sub":"75000000-0000-4000-8000-000000000001","session_id":"75000000-0000-4000-8000-000000000002","is_anonymous":true}', true);
DO $$ BEGIN
 IF public.vrac_pagantes_bolsistas() IS NOT NULL THEN
  RAISE EXCEPTION 'Sessão anônima teve leitura';
 END IF;
END; $$;
RESET ROLE;

DELETE FROM auth.sessions WHERE id = '75000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims',
 '{"sub":"75000000-0000-4000-8000-000000000001","session_id":"75000000-0000-4000-8000-000000000002","is_anonymous":false}', true);
DO $$ BEGIN
 IF public.vrac_pagantes_bolsistas() IS NOT NULL THEN
  RAISE EXCEPTION 'Sessão revogada teve leitura';
 END IF;
END; $$;
ROLLBACK;
