"use client";

import { useState } from "react";
import type { AnalysisFilter } from "../../../lib/student-analyses";
import { choicesFor, reconcileStudentFilters, type StudentFacets } from "../../../lib/student-filter-options";
import { UnavailableOption } from "../filter-form";

export function StudentFilterControls({ fields, facets, recovering = false }: {
  fields: AnalysisFilter[]; facets: StudentFacets; recovering?: boolean;
}) {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(({ key, value }) => [key, value])));
  const [resets, setResets] = useState<string[]>([]);
  const primary = facets.movements
    ? ["semestre", "competencia", "centro", "departamento", "curso"]
    : facets.payments ? ["recorte", "curso", "inicio", "fim"] : ["inicio", "fim", "centro", "departamento", "curso"];
  const advanced = fields.filter(({ key }) => !primary.includes(key));
  const advancedSelected = advanced.filter(({ value }) => value && value !== "padrao").length;

  function renderField(field: AnalysisFilter) {
    const choices = choicesFor(field, values, facets);
    const current = values[field.key];
    const outsideChoices = Boolean((current || (!field.all && choices.length)) && !choices.some((choice) => choice.value === current));
    const extra = !recovering && outsideChoices
      ? field.choices.find((choice) => choice.value === current) : undefined;
    const unavailable = outsideChoices && !extra;
    if (!choices.length && !extra && !unavailable && field.all && !facets.movements && !facets.payments) return null;
    return (
      <label key={field.key}>{field.label}
        <select name={field.key} value={current} aria-invalid={unavailable || undefined} onChange={(event) => {
          const next = reconcileStudentFilters(fields, facets, { ...values, [field.key]: event.target.value });
          setValues(next.values);
          setResets(next.reset);
        }}>
          {field.all && <option value="">{choices.length ? "Todos" : "Sem opções no recorte"}</option>}
          {extra && <option value={extra.value}>{extra.label}</option>}
          {unavailable && <UnavailableOption value={current} />}
          {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
        </select>
      </label>
    );
  }

  return (
    <>
      {primary.flatMap((key) => {
        const field = fields.find((item) => item.key === key);
        return field ? [renderField(field)] : [];
      })}
      {advanced.length > 0 && <details className="advanced-filters" open={advancedSelected > 0 || undefined}>
        <summary>Mais filtros{advancedSelected > 0 ? ` (${advancedSelected} ${recovering ? "selecionados" : "aplicados"})` : ""}</summary>
        <div className="advanced-fields">{advanced.map(renderField)}</div>
      </details>}
      <p className="filter-feedback filter-adjustments" role="status">
        {resets.length ? `Opções ajustadas ao novo recorte: ${resets.join(", ")}.` : ""}
      </p>
    </>
  );
}
