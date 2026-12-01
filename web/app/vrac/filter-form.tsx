"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

function formValues(form: HTMLFormElement) {
  return JSON.stringify([...new FormData(form)]);
}

function checkSelections(form: HTMLFormElement) {
  const start = form.elements.namedItem("inicio");
  const end = form.elements.namedItem("fim");
  const periodError = start instanceof HTMLSelectElement && end instanceof HTMLSelectElement &&
    start.value && end.value && start.value > end.value ? "Escolha um semestre final igual ou posterior ao inicial." : "";
  let unavailable = false;
  for (const select of form.querySelectorAll("select")) {
    const missingOption = select.selectedOptions[0]?.hasAttribute("data-unavailable") ?? false;
    const error = missingOption ? "Escolha uma opção disponível." : select === end ? periodError : "";
    select.setCustomValidity(error);
    if (error) select.setAttribute("aria-invalid", "true");
    else select.removeAttribute("aria-invalid");
    unavailable ||= missingOption;
  }
  return unavailable ? "Substitua as opções marcadas como indisponíveis." : periodError;
}

export function FilterForm({ action, children, error }: { action: string; children: ReactNode; error?: string }) {
  const errorId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const original = useRef("");
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [selectionError, setSelectionError] = useState("");

  function update(form: HTMLFormElement) {
    setSelectionError(checkSelections(form));
    setDirty(formValues(form) !== original.current);
  }

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    original.current = formValues(form);
    checkSelections(form);
    const recover = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setPending(false);
        update(form);
      }
    };
    window.addEventListener("pageshow", recover);
    return () => window.removeEventListener("pageshow", recover);
  }, []);

  return (
    <form ref={formRef} action={`${action}#resultados`} method="get"
      className="filter-form" aria-busy={pending} aria-describedby={error ? errorId : undefined}
      onChange={(event) => {
        const form = event.currentTarget;
        queueMicrotask(() => update(form));
      }}
      onSubmit={(event) => {
        if (pending || checkSelections(event.currentTarget)) {
          event.preventDefault();
          if (!pending) event.currentTarget.reportValidity();
          return;
        }
        setPending(true);
      }}
    >
      {error && <p className="filter-feedback" id={errorId} role="alert">{error}</p>}
      {children}
      <p className="filter-feedback" role="status">
        {selectionError || (pending ? "Atualizando o recorte…" : dirty ? "Filtros alterados. Aplique para recalcular o recorte." : "")}
      </p>
      <div className="filter-actions">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending ? "Aplicando…" : "Aplicar filtros"}
        </button>
        <a href={action} className="reset-filters">Restaurar padrão</a>
      </div>
    </form>
  );
}

export function UnavailableOption({ value }: { value: string }) {
  return <option value={value} data-unavailable>{value ? `${value} (indisponível)` : "Selecione uma opção disponível"}</option>;
}

export function FilterSelect({ label, name, selected, options, all }: {
  label: string; name: string; selected: string; options: string[]; all?: string;
}) {
  const unavailable = selected ? !options.includes(selected) : !all && options.length > 0;
  return <label>{label}<select name={name} defaultValue={selected} aria-invalid={unavailable || undefined}>
    {all && <option value="">{all}</option>}
    {unavailable && <UnavailableOption value={selected} />}
    {options.map((option) => <option key={option}>{option}</option>)}
  </select></label>;
}
