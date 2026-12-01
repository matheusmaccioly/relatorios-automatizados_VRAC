-- Extrato por curso e semestre. A leitura segue a sessão e os acessos de Alunos.
CREATE SCHEMA vrac_pagantes;
REVOKE ALL ON SCHEMA vrac_pagantes FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA vrac_pagantes TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA vrac_pagantes REVOKE ALL ON TABLES
 FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE vrac_pagantes.cargas (
 fingerprint text PRIMARY KEY CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
 criada_em timestamptz NOT NULL DEFAULT now(),
 linhas integer NOT NULL CHECK (linhas BETWEEN 1 AND 4096),
 publicada boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX pagantes_carga_publicada ON vrac_pagantes.cargas (publicada) WHERE publicada;

CREATE TABLE vrac_pagantes.contagens (
 carga text NOT NULL REFERENCES vrac_pagantes.cargas(fingerprint),
 departamento text NOT NULL CHECK (departamento IN ('ADM','ECO','EDU','ELE','FIL','IND','INF')),
 curso text NOT NULL CHECK (length(btrim(curso)) > 0),
 semestre integer NOT NULL CHECK (semestre BETWEEN 10001 AND 99992 AND semestre % 10 IN (1,2)),
 matriculados bigint CHECK (matriculados >= 0),
 matriculados_integrais bigint CHECK (matriculados_integrais >= 0),
 matriculados_parciais bigint CHECK (matriculados_parciais >= 0),
 matriculados_pagantes bigint CHECK (matriculados_pagantes >= 0),
 ingressantes bigint CHECK (ingressantes >= 0),
 ingressantes_integrais bigint CHECK (ingressantes_integrais >= 0),
 ingressantes_parciais bigint CHECK (ingressantes_parciais >= 0),
 ingressantes_pagantes bigint CHECK (ingressantes_pagantes >= 0),
 PRIMARY KEY (carga, departamento, curso, semestre)
);

ALTER TABLE vrac_pagantes.cargas ENABLE ROW LEVEL SECURITY;
ALTER TABLE vrac_pagantes.cargas FORCE ROW LEVEL SECURITY;
ALTER TABLE vrac_pagantes.contagens ENABLE ROW LEVEL SECURITY;
ALTER TABLE vrac_pagantes.contagens FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA vrac_pagantes FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON vrac_pagantes.cargas, vrac_pagantes.contagens TO authenticated;

CREATE POLICY leitura ON vrac_pagantes.cargas FOR SELECT TO authenticated USING (
 publicada AND (SELECT EXISTS (SELECT 1 FROM vrac_alunos.cargas))
);
CREATE POLICY leitura ON vrac_pagantes.contagens FOR SELECT TO authenticated USING (
 carga IN (SELECT fingerprint FROM vrac_pagantes.cargas)
 AND departamento IN (SELECT departamento_curso FROM vrac_alunos.acessos)
);

CREATE FUNCTION public.vrac_pagantes_bolsistas() RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT jsonb_build_object(
  'origin', 'institucional_agregada', 'synthetic', false, 'fingerprint', c.fingerprint,
  'rows', (
   SELECT coalesce(jsonb_agg(jsonb_build_array(
    d.departamento, d.curso, d.semestre,
    d.matriculados, d.matriculados_integrais, d.matriculados_parciais, d.matriculados_pagantes,
    d.ingressantes, d.ingressantes_integrais, d.ingressantes_parciais, d.ingressantes_pagantes
   ) ORDER BY d.departamento,d.curso,d.semestre), '[]'::jsonb)
   FROM (
    SELECT * FROM vrac_pagantes.contagens WHERE carga = c.fingerprint
    ORDER BY departamento, curso, semestre LIMIT 4097
   ) d
  )
 )
 FROM vrac_pagantes.cargas c
 WHERE c.publicada;
$$;
REVOKE ALL ON FUNCTION public.vrac_pagantes_bolsistas() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vrac_pagantes_bolsistas() TO authenticated;
NOTIFY pgrst, 'reload schema';
