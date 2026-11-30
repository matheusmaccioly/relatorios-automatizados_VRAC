import type { ReactNode } from "react";
import { AnalysisNavigation } from "../navigation";

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <><AnalysisNavigation area="Alunos" />{children}</>;
}
