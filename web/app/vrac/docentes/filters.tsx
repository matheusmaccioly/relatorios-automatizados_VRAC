import type { FacultyFilters as SelectedFilters, FacultyOptions } from "../../../lib/faculty";
import { FilterForm } from "../filter-form";
import { DepartmentFilters } from "./department-filters";

export function FacultyFilters({ action, filters, options }: {
  action: string; filters: SelectedFilters; options: FacultyOptions;
}) {
  return (
    <section id="filtros" className="panel filters" aria-labelledby="filters-title" tabIndex={-1}>
      <h2 id="filters-title">Filtros</h2>
      <FilterForm action={action}>
        <DepartmentFilters center={filters.centro} department={filters.departamento} options={options} />
        <label>Quadro
          <select name="quadro" defaultValue={filters.quadro}>
            <option value="">Todos os quadros</option>
            {options.quadros.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
        <label>Situação
          <select name="situacao" defaultValue={filters.situacao}>
            <option value="">Todas as situações</option>
            {options.situacoes.map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
      </FilterForm>
    </section>
  );
}
