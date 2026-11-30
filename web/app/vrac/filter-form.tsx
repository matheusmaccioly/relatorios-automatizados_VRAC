"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

function formValues(form: HTMLFormElement) {
  return JSON.stringify([...new FormData(form)]);
}

export function FilterForm({ action, children }: { action: string; children: ReactNode }) {
  const formRef = useRef<HTMLFormElement>(null);
  const original = useRef("");
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [periodError, setPeriodError] = useState("");

  function update(form: HTMLFormElement) {
    const start = form.elements.namedItem("inicio");
    const end = form.elements.namedItem("fim");
    const error = start instanceof HTMLSelectElement && end instanceof HTMLSelectElement &&
      start.value && end.value && start.value > end.value
      ? "Escolha um semestre final igual ou posterior ao inicial."
      : "";
    if (end instanceof HTMLSelectElement) end.setCustomValidity(error);
    setPeriodError(error);
    setDirty(formValues(form) !== original.current);
  }

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    original.current = formValues(form);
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
      className="filter-form" aria-busy={pending}
      onChange={(event) => {
        const form = event.currentTarget;
        queueMicrotask(() => update(form));
      }}
      onSubmit={(event) => {
        if (pending) {
          event.preventDefault();
          return;
        }
        setPending(true);
      }}
    >
      {children}
      <p className="filter-feedback" role="status">
        {periodError || (pending ? "Atualizando o recorte…" : dirty ? "Filtros alterados. Aplique para atualizar os resultados e os downloads." : "")}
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
