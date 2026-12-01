import { NextRequest, NextResponse } from "next/server";
import { baseUrl, privateHeaders, readVracAccess, safeReturn, sessionCookie } from "./lib/vrac-auth";

const publicRoutes = new Set(["/vrac/auth/entrar", "/vrac/auth/callback", "/vrac/auth/sair", "/vrac/auth/saiu"]);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (publicRoutes.has(pathname) || pathname.startsWith("/vrac/branding/")) return NextResponse.next();
  const api = pathname === "/vrac/api" || pathname.startsWith("/vrac/api/");
  function deny(message: string, status: number) {
    return api ? NextResponse.json({ message }, { status, headers: privateHeaders })
      : new NextResponse(message, { status, headers: { ...privateHeaders, "Content-Type": "text/plain; charset=utf-8" } });
  }
  try {
    const access = readVracAccess(request.cookies.get(sessionCookie)?.value);
    if (access.status === "allowed") {
      const departments = access.scope.departments;
      if (departments) {
        const department = request.nextUrl.searchParams.getAll("departamento");
        const payment = request.nextUrl.searchParams.getAll("recorte");
        if (department.length > 1 || payment.length > 1 ||
            [...department, ...payment].some((value) => value && !departments.has(value.trim().toUpperCase()))) {
          return deny("Sua conta não tem permissão para consultar esse recorte.", 403);
        }
      }
      const response = NextResponse.next();
      response.headers.set("Cache-Control", privateHeaders["Cache-Control"]);
      return response;
    }
    if (access.status === "forbidden") return deny("Sua conta não tem permissão para acessar as análises.", 403);
    if (api) return deny("Entre pelo Portal Administrativo para continuar.", 401);
    const login = new URL("/vrac/auth/entrar", baseUrl());
    login.searchParams.set("next", safeReturn(pathname + search));
    return NextResponse.redirect(login, { headers: privateHeaders });
  } catch {
    return deny("A autenticação está indisponível.", 503);
  }
}

export const config = { matcher: ["/vrac/:path*"] };
