import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";
import { readVracAccess, sessionCookie, type DepartmentAccess } from "./vrac-auth";

export const requireDepartmentAccess = cache(async () => {
  const access = readVracAccess((await cookies()).get(sessionCookie)?.value);
  if (access.status !== "allowed") throw new Error("Acesso às análises indisponível.");
  return access.scope;
});

export function departmentRows<T extends { departamento: string }>(rows: T[], scope: DepartmentAccess) {
  return scope.departments ? rows.filter((row) => scope.departments!.has(row.departamento.trim())) : rows;
}
