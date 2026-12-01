import { getFacultyOverview } from "../../lib/faculty-server";
import { platformName } from "../../lib/branding";
import { facultyLinks, studentLinks } from "./sections";
import { ExportMenu } from "./export-menu";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const canExport = process.env.VRAC_DATA_MODE === "synthetic-file";
  const departments = canExport
    ? await getFacultyOverview({ situacao: "" }).then(({ options }) =>
      options.departamentos.filter(({ departamento }) => /^[A-Z]{3}$/u.test(departamento)),
    ).catch(() => [])
    : [];
  return (
    <main id="conteudo" className="container dashboard home" tabIndex={-1}>
      <header className="home-hero">
        <div className="hero-links">
          <span className="demo-label">Dados fictícios</span>
          <a href="#home-report-title">Ir para o relatório</a>
        </div>
        <h1>{platformName}</h1>
        <p>Explore os indicadores de docentes e alunos da PUC-Rio e exporte os recortes que precisa.</p>
      </header>
      <div className="home-areas" aria-label="Análises disponíveis">
        <Area title="Docentes" accent="faculty" links={facultyLinks} />
        <Area title="Alunos" accent="students" links={studentLinks}
          pending={process.env.VRAC_SYNTHETIC_PAYMENTS_FILE ? undefined : "/vrac/alunos/pagantes"} />
      </div>
      <section className="panel home-report" aria-labelledby="home-report-title">
        <div>
          <h2 id="home-report-title">Relatório completo</h2>
          {canExport ? (
            <p>As análises usam os filtros iniciais do departamento escolhido. O arquivo identifica as análises indisponíveis no recorte.</p>
          ) : <p>A exportação consolidada está disponível no modo de demonstração por arquivos.</p>}
        </div>
        {canExport && <form className="filter-form report-form" method="get" action="/vrac/api/relatorios/completo" data-report-download>
          <label>Departamento<select name="departamento">
            <option value="">Todos</option>
            {departments.map(({ departamento }) => (
              <option key={departamento} value={departamento}>{departamento}</option>
            ))}
          </select></label>
          <ExportMenu>
            <button type="submit" name="formato" value="pdf">Relatório (PDF)</button>
            <button type="submit" name="formato" value="zip">Pacote completo (ZIP)</button>
          </ExportMenu>
        </form>}
      </section>
    </main>
  );
}

function Area({ title, accent, links, pending }: {
  title: string; accent: string; links: typeof facultyLinks; pending?: string;
}) {
  return (
    <section className={`panel analysis-card analysis-card-${accent}`} aria-label={title}>
      <h2>{title}</h2>
      <ul>
        {links.map(({ href, label, detail }) => (
          <li key={href}><a href={href}>
            <strong>{label}</strong><span>{href === pending ? "Aguardando extrato" : detail}</span>
          </a></li>
        ))}
      </ul>
    </section>
  );
}
