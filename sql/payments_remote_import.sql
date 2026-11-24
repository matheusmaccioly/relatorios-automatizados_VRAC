BEGIN;
LOCK TABLE vrac_pagantes.cargas IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE pagantes_linhas ON COMMIT DROP AS
 SELECT * FROM jsonb_populate_recordset(NULL::vrac_pagantes.contagens, {payload}::jsonb);

INSERT INTO vrac_pagantes.cargas (fingerprint, linhas)
 SELECT carga, count(*) FROM pg_temp.pagantes_linhas GROUP BY carga
 ON CONFLICT (fingerprint) DO NOTHING;
INSERT INTO vrac_pagantes.contagens
 SELECT * FROM pg_temp.pagantes_linhas ON CONFLICT DO NOTHING;

DO $$
DECLARE lote text := (SELECT carga FROM pg_temp.pagantes_linhas LIMIT 1);
BEGIN
 IF (SELECT linhas FROM vrac_pagantes.cargas WHERE fingerprint = lote)
    IS DISTINCT FROM (SELECT count(*) FROM pg_temp.pagantes_linhas)
 OR EXISTS (
    (SELECT * FROM pg_temp.pagantes_linhas
     EXCEPT ALL SELECT * FROM vrac_pagantes.contagens WHERE carga = lote)
    UNION ALL
    (SELECT * FROM vrac_pagantes.contagens WHERE carga = lote
     EXCEPT ALL SELECT * FROM pg_temp.pagantes_linhas)
 ) THEN RAISE EXCEPTION 'Carga de Pagantes x Bolsistas não conferida'; END IF;

 UPDATE vrac_pagantes.cargas SET publicada = false WHERE publicada AND fingerprint <> lote;
 UPDATE vrac_pagantes.cargas SET publicada = true WHERE fingerprint = lote AND NOT publicada;
END; $$;
COMMIT;
