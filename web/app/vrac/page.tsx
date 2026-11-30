import { getFacultyOverview } from "../../lib/faculty-server";
import { platformName } from "../../lib/branding";
import { facultyLinks, studentLinks } from "./sections";

export const dynamic = "force-dynamic";

export default async function Dashboard() {
  const departments = await getFacultyOverview({ situacao: "" })
    .then(({ options }) => options.departamentos)
    .catch(() => []);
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
          <p>Escolha o departamento para exportar em PDF ou ZIP. As análises usam os filtros iniciais de cada tela para esse departamento.</p>
        </div>
        <form className="filter-form report-form" method="get" action="/vrac/api/relatorios/completo">
          <label>Departamento<select name="departamento">
            <option value="">Todos</option>
            {departments.map(({ departamento }) => (
              <option key={departamento} value={departamento}>{departamento}</option>
            ))}
          </select></label>
          <div className="area-links">
            <button className="button button-primary" name="formato" value="pdf">Baixar PDF</button>
            <button className="button button-secondary" name="formato" value="zip">Baixar ZIP</button>
          </div>
        </form>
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
