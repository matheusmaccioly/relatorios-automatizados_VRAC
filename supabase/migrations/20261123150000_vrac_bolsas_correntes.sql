-- Bolsas: dados pseudonimizados em esquema privado e apenas agregados na API.
CREATE SCHEMA vrac_bolsas;
REVOKE ALL ON SCHEMA vrac_bolsas FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA vrac_bolsas REVOKE ALL ON TABLES
 FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE vrac_bolsas.cargas (
 id uuid PRIMARY KEY,
 periodo integer NOT NULL CHECK (periodo BETWEEN 10001 AND 99992 AND periodo % 10 IN (1,2)),
 fingerprint text NOT NULL UNIQUE CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
 publicada boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX bolsas_carga_publicada ON vrac_bolsas.cargas (publicada) WHERE publicada;

CREATE TABLE vrac_bolsas.matriculas (
 carga uuid NOT NULL REFERENCES vrac_bolsas.cargas(id),
 aluno uuid NOT NULL,
 departamento text NOT NULL CHECK (departamento IN ('ADM','ECO','EDU','ELE','FIL','IND','INF','DIR')),
 PRIMARY KEY (carga, aluno)
);
CREATE INDEX bolsas_matriculas_escopo ON vrac_bolsas.matriculas (carga, departamento, aluno);

CREATE TABLE vrac_bolsas.populacao (
 carga uuid NOT NULL,
 linha integer NOT NULL CHECK (linha > 0),
 aluno uuid NOT NULL,
 ch_periodo jsonb NOT NULL,
 ch_cadastro jsonb NOT NULL,
 dimensoes jsonb NOT NULL CHECK (jsonb_typeof(dimensoes) = 'object'),
 curso_codigo text, curso_nome text, hab_codigo text, hab_nome text,
 nivel text NOT NULL, subnivel text,
 PRIMARY KEY (carga, linha),
 FOREIGN KEY (carga, aluno) REFERENCES vrac_bolsas.matriculas(carga, aluno)
);
CREATE INDEX bolsas_populacao_aluno ON vrac_bolsas.populacao (carga, aluno);

CREATE TABLE vrac_bolsas.movimentos (
 carga uuid NOT NULL,
 linha integer NOT NULL CHECK (linha > 0),
 aluno uuid NOT NULL,
 mes integer NOT NULL CHECK (mes BETWEEN 1 AND 12),
 setor text, grupo text, tipo text, percentual integer,
 PRIMARY KEY (carga, linha),
 FOREIGN KEY (carga, aluno) REFERENCES vrac_bolsas.matriculas(carga, aluno)
);
CREATE INDEX bolsas_movimentos_aluno ON vrac_bolsas.movimentos (carga, aluno, mes);

ALTER TABLE vrac_bolsas.cargas ENABLE ROW LEVEL SECURITY;
ALTER TABLE vrac_bolsas.matriculas ENABLE ROW LEVEL SECURITY;
ALTER TABLE vrac_bolsas.populacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE vrac_bolsas.movimentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA vrac_bolsas FROM PUBLIC, anon, authenticated, service_role;

-- Único leitor dos dados de bolsas: schema fora da API, sem SQL dinâmico.
-- Como proprietário, precisa repetir explicitamente a autorização de alunos.
CREATE FUNCTION vrac_bolsas.consultar(
 p_operacao text, p_carga uuid, p_departamentos text[], p_meses integer[],
 p_filtros jsonb, p_detalhar boolean
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
 lote vrac_bolsas.cargas%ROWTYPE;
 permitidos text[];
 meses integer[];
 resultado jsonb;
 usuario uuid := auth.uid();
 academicos text[] := ARRAY['centro','curso','habilitacao','turno','forma_ingresso',
                            'nivel','subnivel','periodo_ingresso','situacao'];
BEGIN
 IF usuario IS NULL OR NOT vrac_app.active_session()
 OR coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'false'
 OR NOT EXISTS (SELECT 1 FROM vrac_alunos.cargas c WHERE c.liberada) THEN
  RAISE EXCEPTION 'Acesso de alunos indisponível' USING ERRCODE = '42501';
 END IF;
 SELECT * INTO lote FROM vrac_bolsas.cargas WHERE publicada;
 SELECT array_agg(departamento ORDER BY departamento) INTO permitidos
 FROM (
  SELECT DISTINCT m.departamento FROM vrac_bolsas.matriculas m
  JOIN vrac_alunos.acessos a ON a.usuario_id = usuario AND a.departamento_curso = m.departamento
  WHERE m.carga = lote.id
 ) d;
 IF permitidos IS NULL THEN
  IF p_operacao = 'opcoes' THEN RETURN NULL; END IF;
  RAISE EXCEPTION 'Recorte de bolsas indisponível' USING ERRCODE = '42501';
 END IF;
 SELECT ARRAY(SELECT DISTINCT b.mes FROM vrac_bolsas.movimentos b
  JOIN vrac_bolsas.matriculas m USING(carga, aluno)
  WHERE b.carga = lote.id AND m.departamento = ANY(permitidos) ORDER BY b.mes) INTO meses;

 IF p_operacao = 'opcoes' THEN
  RETURN jsonb_build_object('batch', lote.id, 'fingerprint', lote.fingerprint,
   'period', lote.periodo, 'departments', permitidos, 'months', meses);
 END IF;
 IF p_carga IS DISTINCT FROM lote.id OR p_departamentos IS NULL
 OR cardinality(p_departamentos) NOT BETWEEN 1 AND 8
 OR array_position(p_departamentos, NULL) IS NOT NULL OR NOT p_departamentos <@ permitidos THEN
  RAISE EXCEPTION 'Recorte de bolsas indisponível' USING ERRCODE = '42501';
 END IF;
 IF p_operacao IS NULL OR p_operacao NOT IN ('filtros','calcular')
 OR p_meses IS NULL OR cardinality(p_meses) > 6 OR array_position(p_meses, NULL) IS NOT NULL
 OR NOT p_meses <@ meses OR p_filtros IS NULL OR jsonb_typeof(p_filtros) <> 'object'
 OR p_detalhar IS NULL THEN
  RAISE EXCEPTION 'Parâmetros de bolsas inválidos' USING ERRCODE = '22023';
 END IF;
 IF EXISTS (SELECT 1 FROM jsonb_each(p_filtros) f
  WHERE NOT f.key = ANY(academicos || ARRAY['setor','tipo'])
  OR CASE WHEN jsonb_typeof(f.value) = 'array'
   THEN jsonb_array_length(f.value) > 1000 OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(f.value) item WHERE jsonb_typeof(item) NOT IN ('string','null')
   ) ELSE true END
 ) THEN RAISE EXCEPTION 'Filtro de bolsas inválido' USING ERRCODE = '22023'; END IF;

 WITH autorizada AS MATERIALIZED (
  SELECT p.*, m.departamento FROM vrac_bolsas.populacao p
  JOIN vrac_bolsas.matriculas m USING(carga, aluno)
  WHERE p.carga = lote.id AND m.departamento = ANY(permitidos)
 ), catalogo AS (
  SELECT ch_cadastro, max(curso_nome COLLATE "C") AS curso, max(nivel COLLATE "C") AS nivel,
         max(subnivel COLLATE "C") AS subnivel
  FROM autorizada GROUP BY ch_cadastro
 ), recorte AS MATERIALIZED (
  SELECT p.aluno, p.curso_codigo, p.curso_nome, p.hab_codigo, p.hab_nome,
   p.dimensoes || jsonb_build_object('curso', c.curso, 'nivel', c.nivel, 'subnivel', c.subnivel) AS dims
  FROM autorizada p LEFT JOIN catalogo c ON c.ch_cadastro = p.ch_periodo
  WHERE p.departamento = ANY(p_departamentos)
 ), populacao AS MATERIALIZED (
  SELECT r.* FROM recorte r WHERE NOT EXISTS (
   SELECT 1 FROM jsonb_each(p_filtros) f
   WHERE f.key = ANY(academicos) AND NOT f.value @> jsonb_build_array(r.dims->f.key)
  )
 ), matriculas AS (SELECT DISTINCT aluno FROM populacao), movimentos AS MATERIALIZED (
  SELECT b.aluno,b.grupo,b.tipo,b.percentual FROM vrac_bolsas.movimentos b JOIN matriculas USING(aluno)
  WHERE b.carga = lote.id AND (cardinality(p_meses)=0 OR b.mes=ANY(p_meses))
  AND (NOT p_filtros ? 'setor' OR p_filtros->'setor' @> jsonb_build_array(b.setor))
  AND (NOT p_filtros ? 'tipo' OR p_filtros->'tipo' @> jsonb_build_array(b.tipo))
 ), pesos AS (SELECT aluno, count(*) AS quantidade FROM movimentos GROUP BY aluno),
 categorias AS (
  SELECT DISTINCT aluno, curso_codigo, curso_nome,
   CASE WHEN p_detalhar THEN hab_codigo END AS hab_codigo,
   CASE WHEN p_detalhar THEN hab_nome END AS hab_nome, dims->>'forma_ingresso' AS ingresso
  FROM populacao
 )
 SELECT CASE WHEN p_operacao = 'filtros' THEN jsonb_build_object('filters', (
  SELECT coalesce(jsonb_object_agg(key, itens), '{}'::jsonb) FROM (
   SELECT key, jsonb_agg(DISTINCT valor) itens FROM (
    SELECT f.key, f.value AS valor FROM (SELECT DISTINCT dims FROM recorte) r
     CROSS JOIN LATERAL jsonb_each(r.dims) f
    UNION ALL
    SELECT f.key, f.value FROM vrac_bolsas.movimentos b
     JOIN (SELECT DISTINCT aluno FROM recorte) r USING(aluno)
     CROSS JOIN LATERAL jsonb_each(jsonb_build_object('setor',b.setor,'tipo',b.tipo)) f
     WHERE b.carga = lote.id
   ) f GROUP BY key
  ) v
 )) ELSE jsonb_build_object(
  'population', (SELECT count(*) FROM matriculas),
  'recipients', (SELECT count(*) FROM pesos),
  'movements', (SELECT count(*) FROM movimentos),
  'bands', (SELECT coalesce(jsonb_agg(jsonb_build_array(percentual,q)), '[]'::jsonb)
            FROM (SELECT percentual,count(*) q FROM movimentos GROUP BY percentual) b),
  'groups', (SELECT coalesce(jsonb_agg(jsonb_build_array(grupo,tipo,q)), '[]'::jsonb)
             FROM (SELECT grupo,tipo,count(*) q FROM movimentos GROUP BY grupo,tipo) g),
  'entries', (SELECT coalesce(jsonb_agg(jsonb_build_array(curso_codigo,curso_nome,hab_codigo,hab_nome,ingresso,q)), '[]'::jsonb)
              FROM (SELECT curso_codigo,curso_nome,hab_codigo,hab_nome,ingresso,sum(quantidade) q
               FROM categorias JOIN pesos USING(aluno) GROUP BY 1,2,3,4,5) i)
 ) END INTO resultado;
 RETURN resultado || jsonb_build_object('batch', lote.id);
END; $$;

REVOKE ALL ON FUNCTION vrac_bolsas.consultar(text,uuid,text[],integer[],jsonb,boolean)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION vrac_bolsas.consultar(text,uuid,text[],integer[],jsonb,boolean) TO authenticated;

CREATE FUNCTION public.vrac_bolsas_correntes(
 p_operacao text, p_carga uuid DEFAULT NULL, p_departamentos text[] DEFAULT '{}',
 p_meses integer[] DEFAULT '{}', p_filtros jsonb DEFAULT '{}', p_detalhar boolean DEFAULT false
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT vrac_bolsas.consultar(p_operacao,p_carga,p_departamentos,p_meses,p_filtros,p_detalhar);
$$;
-- O wrapper precisa resolver o nome qualificado; as tabelas seguem sem grants.
GRANT USAGE ON SCHEMA vrac_bolsas TO authenticated;
REVOKE ALL ON FUNCTION public.vrac_bolsas_correntes(text,uuid,text[],integer[],jsonb,boolean)
 FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vrac_bolsas_correntes(text,uuid,text[],integer[],jsonb,boolean)
 TO authenticated;
NOTIFY pgrst, 'reload schema';
