SELECT c.publicada, count(d.semestre) AS linhas,
 count(DISTINCT d.departamento) AS departamentos, count(DISTINCT d.semestre) AS semestres,
 min(d.semestre) AS inicio, max(d.semestre) AS fim
FROM vrac_pagantes.cargas c
JOIN vrac_pagantes.contagens d ON d.carga = c.fingerprint
WHERE c.fingerprint = {fingerprint} AND c.linhas = (
 SELECT count(*) FROM vrac_pagantes.contagens WHERE carga = c.fingerprint
)
GROUP BY c.publicada;
