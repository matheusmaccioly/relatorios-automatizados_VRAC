import type { FacultyFilters as SelectedFilters, FacultyOptions, FilterInput } from "../../../lib/faculty";
import { FilterForm, FilterSelect } from "../filter-form";
import { submittedValue } from "../filter-page";
import { DepartmentFilters } from "./department-filters";

export function FacultyFilters({ action, filters, options, raw, error }: {
  action: string; filters: SelectedFilters; options: FacultyOptions; raw?: FilterInput; error?: string;
}) {
  return (
    <section id="filtros" className="panel filters" aria-labelledby="filters-title" tabIndex={-1}>
      <h2 id="filters-title">Filtros</h2>
      <FilterForm action={action} error={error}>
        <DepartmentFilters center={submittedValue(raw, "centro", filters.centro)}
          department={submittedValue(raw, "departamento", filters.departamento)} options={options} />
        <FilterSelect label="Quadro" name="quadro" selected={submittedValue(raw, "quadro", filters.quadro)}
          options={options.quadros} all="Todos os quadros" />
        <FilterSelect label="Situação" name="situacao" selected={submittedValue(raw, "situacao", filters.situacao)}
          options={options.situacoes} all="Todas as situações" />
      </FilterForm>
    </section>
  );
}
