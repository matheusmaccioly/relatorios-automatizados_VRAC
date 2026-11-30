"use client";

import { usePathname } from "next/navigation";
import { facultyLinks, studentLinks } from "./sections";
const mainLinks = [
  { href: "/vrac", label: "Início" },
  { href: "/vrac/docentes", label: "Docentes" },
  { href: "/vrac/alunos", label: "Alunos" },
];

export function PrimaryNavigation() {
  const path = usePathname();
  return (
    <nav className="primary-nav" aria-label="Navegação principal">
      {mainLinks.map(({ href, label }) => {
        const active = path === href || (href !== "/vrac" && path.startsWith(href + "/"));
        return <a href={href} key={href} aria-current={active ? (path === href ? "page" : "location") : undefined}>{label}</a>;
      })}
    </nav>
  );
}

export function AnalysisNavigation({ area }: { area: "Docentes" | "Alunos" }) {
  const path = usePathname();
  const links = area === "Docentes" ? facultyLinks : studentLinks;
  return (
    <div className="analysis-nav">
      <nav className="container" aria-label={`Análises de ${area.toLowerCase()}`}>
        {links.map(({ href, label }) => (
          <a href={href} key={href} aria-current={path === href ? "page" : undefined}>{label}</a>
        ))}
      </nav>
    </div>
  );
}
