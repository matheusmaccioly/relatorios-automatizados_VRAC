"use client";

import { useEffect, useRef, useState } from "react";
import type { TeachingAllocation } from "../../../../lib/faculty-workload";
import { DataTable } from "./data-table";

type LoadState =
  | { status: "idle" | "loading" | "error" }
  | { status: "loaded"; classes: TeachingAllocation[] };

export function WorkloadClasses({ id, count, href }: { id: string; count: number; href: string }) {
  const [state, setState] = useState<LoadState>({ status: "idle" });
  const controller = useRef<AbortController | null>(null);
  const summary = useRef<HTMLElement>(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function load() {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setState({ status: "loading" });
    try {
      const response = await fetch(href, { cache: "no-store", signal: request.signal });
      if (!response.ok) throw new Error("Turmas indisponíveis.");
      const { turmas } = await response.json() as { turmas: TeachingAllocation[] };
      if (!Array.isArray(turmas)) throw new Error("Resposta sem turmas.");
      if (!request.signal.aborted) setState({ status: "loaded", classes: turmas });
    } catch {
      if (!request.signal.aborted) setState({ status: "error" });
    } finally {
      controller.current = null;
    }
  }

  const classes = state.status === "loaded" ? state.classes : undefined;
  const empty = count === 0 || classes?.length === 0;
  return (
    <details onToggle={(event) => {
      if (event.currentTarget.open && count > 0 && state.status === "idle") void load();
    }}>
      <summary className="table-heading" ref={summary}>{id} · {count} turma(s)</summary>
      {empty ? <p className="no-results">Sem turmas registradas no semestre.</p> : (
        <>
          {state.status === "loading" && <p className="no-results" role="status">Carregando turmas…</p>}
          {state.status === "error" && (
            <div className="no-results">
              <p role="status">Não foi possível carregar as turmas deste vínculo.</p>
              <button type="button" className="button button-secondary" onClick={() => {
                summary.current?.focus();
                void load();
              }}>Tentar novamente</button>
            </div>
          )}
          {classes && <DataTable label={`Turmas de ${id}`}
            headers={["Oferta", "Disciplina", "Turma", "Nível", "Créditos", "CH Real na disciplina", "Vagas ocupadas"]}
            rows={classes.map((item) => [item.oferta, [item.disciplina, item.nome].filter(Boolean).join(" · "),
              item.turma, item.nivel, item.creditos, item.chNaDisciplina, item.vagasOcupadas])}
          />}
        </>
      )}
    </details>
  );
}
