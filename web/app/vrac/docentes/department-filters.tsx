"use client";

import { useState } from "react";
import type { FacultyOptions } from "../../../lib/faculty";
import { UnavailableOption } from "../filter-form";

export function DepartmentFilters({ center, department, options, departmentLabel = "Departamento" }: {
  center: string; department: string; options: FacultyOptions; departmentLabel?: string;
}) {
  const [selectedCenter, setCenter] = useState(center);
  const [selectedDepartment, setDepartment] = useState(department);
  const available = options.departamentos.filter((item) => !selectedCenter || item.centro === selectedCenter);
  const invalidCenter = Boolean(selectedCenter && !options.centros.includes(selectedCenter));
  const invalidDepartment = Boolean(selectedDepartment && !available.some((item) => item.departamento === selectedDepartment));
  return (
    <>
      <label>Centro
        <select name="centro" value={selectedCenter} aria-invalid={invalidCenter || undefined} onChange={(event) => {
          const next = event.target.value;
          if (next && !options.departamentos.some((item) => item.centro === next && item.departamento === selectedDepartment)) {
            setDepartment("");
          }
          setCenter(next);
        }}>
          <option value="">Todos os centros</option>
          {invalidCenter && <UnavailableOption value={selectedCenter} />}
          {options.centros.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label>{departmentLabel}
        <select name="departamento" value={selectedDepartment} aria-invalid={invalidDepartment || undefined}
          onChange={(event) => setDepartment(event.target.value)}>
          <option value="">Todos os departamentos</option>
          {invalidDepartment && <UnavailableOption value={selectedDepartment} />}
          {available.map(({ departamento }) => <option key={departamento}>{departamento}</option>)}
        </select>
      </label>
    </>
  );
}
