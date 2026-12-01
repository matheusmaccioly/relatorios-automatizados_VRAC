type AnalysisLink = { href: string; label: string; detail: string; scope?: "cadastro-docente" | "academico" };

export const facultyLinks: AnalysisLink[] = [
  { href: "/vrac/docentes", label: "Panorama docente", detail: "Vínculos por departamento e quadro", scope: "cadastro-docente" },
  { href: "/vrac/docentes/comparacao", label: "Comparação por quadro", detail: "Dois grupos no mesmo recorte", scope: "cadastro-docente" },
  { href: "/vrac/docentes/historico", label: "Histórico de docentes", detail: "Evolução mensal e semestral" },
  { href: "/vrac/docentes/carga-horaria", label: "Carga horária", detail: "Horas reais, contratadas e turmas", scope: "cadastro-docente" },
  { href: "/vrac/docentes/gratificacoes", label: "Gratificações e funções", detail: "Lançamentos e dupla função", scope: "cadastro-docente" },
];

export const studentLinks: AnalysisLink[] = [
  { href: "/vrac/alunos/geral", label: "Análise geral", detail: "Séries acadêmicas por semestre e curso", scope: "academico" },
  { href: "/vrac/alunos/bolsas", label: "Análise corrente de bolsas", detail: "Matrículas com bolsa e movimentos", scope: "academico" },
  { href: "/vrac/alunos/pagantes", label: "Pagantes × Bolsistas", detail: "Distribuição por tipo de bolsa" },
];

const analysisScopes = new Map([...facultyLinks, ...studentLinks].map(({ href, scope }) => [href, scope]));

export function analysisHref(from: string, to: string, query?: Pick<URLSearchParams, "getAll" | "toString">) {
  if (!query) return to;
  if (from === to) {
    const current = query.toString();
    return current ? `${to}?${current}` : to;
  }
  const scope = analysisScopes.get(from);
  if (!scope || scope !== analysisScopes.get(to)) return to;

  const carried = new URLSearchParams();
  for (const field of ["centro", "departamento"]) {
    const values = query.getAll(field);
    if (values.length === 1 && values[0].trim().length > 0) carried.set(field, values[0]);
  }
  return carried.size ? `${to}?${carried}` : to;
}
