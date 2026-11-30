import type { ReactNode } from "react";
import { AnalysisNavigation } from "../navigation";

export default function FacultyLayout({ children }: { children: ReactNode }) {
  return <><AnalysisNavigation area="Docentes" />{children}</>;
}
