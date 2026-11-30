import { FacultyInputError, type FilterInput } from "../../../../lib/faculty";
import { getFacultyWorkload } from "../../../../lib/faculty-server";
import { facultyWorkloadReport } from "../../../../lib/report-data";
import { FacultyReportLinks, facultyReportQuery } from "../report-links";
import { FilterForm } from "../../filter-form";
import { AppliedFilters } from "../../applied-filters";
import { ReportChartPanels } from "../../report-chart-panel";
import { DepartmentFilters } from "../department-filters";

export const dynamic = "force-dynamic";
const path = "/vrac/docentes/carga-horaria";
const number = new Intl.NumberFormat("pt-BR");
const value = (amount: number | string | null) => amount === null
  ? "Ausente"
  : typeof amount === "number" ? number.format(amount) : amount;
type Result = Awaited<ReturnType<typeof getFacultyWorkload>>;

export default async function FacultyWorkloadPage({ searchParams }: { searchParams: Promise<FilterInput> }) {
  let result: Result | undefined;
  let message = "";
  try {
    result = await getFacultyWorkload(await searchParams);
  } catch (error) {
    message = error instanceof FacultyInputError ? error.message : "Configure a amostra fictícia de carga horária para abrir a análise.";
  }
  return (
    <main id="conteudo" className="container dashboard" tabIndex={-1}>
      <div className="data-notice"><p><strong>Dados fictícios.</strong> Ambiente de demonstração.</p></div>
      <header className="page-heading">
        <h1>Carga horária dos docentes</h1>
        <p>Consulte Horas Reais, CH Contratada e turmas por semestre.</p>
      </header>
      {result ? <WorkloadResults result={result} /> :
        <section id="resultados" className="panel message-panel" tabIndex={-1}>
          <h2>Análise indisponível</h2><p>{message}</p><a href={path}>Voltar aos filtros iniciais</a>
        </section>}
    </main>
  );
}

function WorkloadResults({ result }: { result: Result }) {
  const { filters, options, totals, details, distributions, csvHref } = result;
  return (
    <div className="dashboard-grid">
      <section id="filtros" className="panel filters" tabIndex={-1}>
        <h2>Filtros</h2>
        <FilterForm action={path}>
          <DepartmentFilters center={filters.centro} department={filters.departamento}
            options={options} departmentLabel="Departamento de alocação" />
          <Select label="Semestre" name="semestre" selected={filters.semestre} options={options.periods} />
          <Select label="Quadro" name="quadro" selected={filters.quadro} options={options.quadros} all="Todos" />
          <Select label="Categoria funcional" name="categoria" selected={filters.categoria} options={options.categories} all="Todas" />
          <Select label="Situação no cadastro" name="situacao" selected={filters.situacao} options={options.situacoes} all="Todas" />
        </FilterForm>
      </section>
      <section id="resultados" className="results" aria-labelledby="workload-results" tabIndex={-1}>
        <div className="results-heading">
          <h2 id="workload-results">Resultados do recorte</h2>
          <a className="back-to-filters" href="#filtros">Editar filtros</a>
          <FacultyReportLinks id="carga-horaria" csvHref={csvHref} csvLabel="CSV de docentes" showOther={details.length > 0} />
        </div>
        <AppliedFilters filters={[
          ["Centro", filters.centro], ["Departamento", filters.departamento], ["Semestre", filters.semestre],
          ["Quadro", filters.quadro], ["Categoria funcional", filters.categoria], ["Situação", filters.situacao],
        ]} />
        {details.length ? (
          <>
            <div className="analysis-metrics">
              <p>Vínculos docentes: <strong>{value(totals.vinculos)}</strong></p>
              <p>Horas Reais informadas: <strong>{value(totals.real)}</strong>{totals.partial && " · cobertura parcial"}</p>
              <p>Vínculos sem Horas Reais informadas: <strong>{value(totals.missing)}</strong></p>
            </div>
            <p>Horas Reais vêm da fonte de carga por semestre. A CH Real na disciplina e os créditos aparecem no detalhe de cada turma.</p>
            <p>O Indicador de CH reproduz a regra do Streamlit. A unidade e as faixas da amostra precisam de conferência antes do uso institucional.</p>
            <ReportChartPanels report={facultyWorkloadReport(result)} query={facultyReportQuery(csvHref)} categoryLabel="Faixa" />
            <section className="panel table-panel" aria-label="Carga por docente">
              <div className="table-heading"><h3>Carga por docente</h3></div>
              <DataTable label="Carga por docente"
                headers={["Vínculo fictício", "Departamento", "Quadro", "Categoria", "Horas Reais", "CH Contratada", "Indicador de CH", "Cobertura"]}
                rows={details.map((row) => [row.id, row.departamento, row.quadro, row.category, row.real,
                  row.conflict ? "Valores conflitantes" : row.contracted, row.indicator, row.coverage])}
              />
            </section>
            {distributions.map(({ title, rows }) => (
              <details className="panel table-panel" key={title}>
                <summary className="table-heading">{title}</summary>
                <DataTable label={title} headers={["Faixa", "Quadro", "Vínculos"]}
                  rows={rows.map((row) => [row.label, row.quadro, row.count])}
                  barMax={Math.max(1, ...rows.map((row) => row.count))} />
              </details>
            ))}
            <section className="panel table-panel" aria-label="Turmas por docente">
              <div className="table-heading">
                <h3>Turmas por docente</h3>
                <a href={`${csvHref}&tabela=turmas`}>Baixar CSV de turmas</a>
              </div>
              {details.map((row) => (
                <details key={row.id}>
                  <summary className="table-heading">{row.id} · {row.classes.length} turma(s)</summary>
                  {row.classes.length ? <DataTable label={`Turmas de ${row.id}`}
                    headers={["Oferta", "Disciplina", "Turma", "Nível", "Créditos", "CH Real na disciplina", "Vagas ocupadas"]}
                    rows={row.classes.map((item) => [item.oferta, [item.disciplina, item.nome].filter(Boolean).join(" · "),
                      item.turma, item.nivel, item.creditos, item.chNaDisciplina, item.vagasOcupadas])}
                  /> : <p className="no-results">Sem turmas registradas no semestre.</p>}
                </details>
              ))}
            </section>
          </>
        ) : <p className="no-results">Nenhum vínculo com registro de carga horária neste recorte.</p>}
      </section>
    </div>
  );
}

function DataTable({ label, headers, rows, barMax }: {
  label: string; headers: string[]; rows: (string | number | null)[][]; barMax?: number;
}) {
  return (
    <div className="table-wrap" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>{headers.map((header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => (
          <tr key={index}>{row.map((cell, column) =>
            barMax && column === headers.length - 1 && typeof cell === "number" ? (
              <td className="table-number" key={headers[column]}>
                <span className="bar-track" aria-hidden="true">
                  <span className="bar-fill" style={{ width: `${100 * cell / barMax}%` }} />
                </span><span>{value(cell)}</span>
              </td>
            ) : <td key={headers[column]}>{value(cell)}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function Select({ label, name, selected, options, all }: {
  label: string; name: string; selected: string; options: string[]; all?: string;
}) {
  return <label>{label}<select name={name} defaultValue={selected}>
    {all && <option value="">{all}</option>}
    {options.map((item) => <option key={item}>{item}</option>)}
  </select></label>;
}
