"use client";

import { Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { analysisHref, facultyLinks, studentLinks } from "./sections";
const mainLinks = [
  { href: "/vrac", label: "Início" },
  { href: "/vrac/docentes", label: "Docentes" },
  { href: "/vrac/alunos", label: "Alunos" },
];

type Area = "Docentes" | "Alunos";
type Query = Parameters<typeof analysisHref>[2];

export function PrimaryNavigation() {
  return <Suspense fallback={<NavigationLinks />}><ScopedNavigation /></Suspense>;
}

export function AnalysisNavigation({ area }: { area: Area }) {
  return <Suspense fallback={<NavigationLinks area={area} />}><ScopedNavigation area={area} /></Suspense>;
}

function ScopedNavigation({ area }: { area?: Area }) {
  const query = useSearchParams();
  return <NavigationLinks area={area} query={query} />;
}

function NavigationLinks({ area, query }: { area?: Area; query?: Query }) {
  const path = usePathname();
  if (!area) {
    return (
      <nav className="primary-nav" aria-label="Navegação principal">
        {mainLinks.map(({ href, label }) => {
          const active = path === href || (href !== "/vrac" && path.startsWith(href + "/"));
          const target = href === "/vrac/alunos" ? "/vrac/alunos/geral" : href;
          return <a href={analysisHref(path, target, query)} key={href}
            aria-current={active ? (path === target ? "page" : "location") : undefined}>{label}</a>;
        })}
      </nav>
    );
  }

  const links = area === "Docentes" ? facultyLinks : studentLinks;
  return (
    <div className="analysis-nav">
      <nav className="container" aria-label={`Análises de ${area.toLowerCase()}`}>
        {links.map(({ href, label }) => (
          <a href={analysisHref(path, href, query)} key={href} aria-current={path === href ? "page" : undefined}>{label}</a>
        ))}
      </nav>
    </div>
  );
}
