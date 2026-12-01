import { NextRequest, NextResponse } from "next/server";
import {
  baseUrl, beginLogin, completeLogin, cookieOptions, isDemo, loginAge, loginCookie, logoutCookie,
  logoutUrl, privateHeaders, sessionAge, sessionCookie,
} from "../../../../lib/vrac-auth";

export const runtime = "nodejs";

type Context = { params: Promise<{ action: string }> };
const text = (message: string, status: number) => new NextResponse(message, {
  status, headers: { ...privateHeaders, "Content-Type": "text/plain; charset=utf-8" },
});

function clear(response: NextResponse, ...names: string[]) {
  for (const name of names) response.cookies.set(name, "", { ...cookieOptions, maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest, { params }: Context) {
  const { action } = await params;
  try {
    if (isDemo()) return text("Rota indisponível.", 404);
    if (action === "saiu") return new NextResponse(
      '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Sessão encerrada</title><body><main><h1>Sessão encerrada</h1><a href="/vrac/auth/entrar">Entrar pelo Portal Administrativo</a></main></body></html>',
      { headers: { ...privateHeaders, "Content-Type": "text/html; charset=utf-8" } },
    );
    if (action === "entrar") {
      const { url, login } = await beginLogin(request.nextUrl.searchParams.get("next"));
      const response = NextResponse.redirect(url, { status: 302, headers: privateHeaders });
      response.cookies.set(loginCookie, login, { ...cookieOptions, maxAge: loginAge });
      return response;
    }
    if (action !== "callback") return text("Rota indisponível.", 404);
    try {
      const result = await completeLogin(request.nextUrl.searchParams, request.cookies.get(loginCookie)?.value);
      if (result.status === "invalid") return clear(text("Entre novamente pelo Portal Administrativo.", 400), loginCookie);
      if (result.status === "denied") return clear(text("Sua conta não tem permissão para acessar as análises.", 403),
        loginCookie, sessionCookie, logoutCookie);
      const response = clear(NextResponse.redirect(new URL(result.next, baseUrl()), { status: 303, headers: privateHeaders }),
        loginCookie, logoutCookie);
      response.cookies.set(sessionCookie, result.session, { ...cookieOptions, maxAge: sessionAge });
      if (result.logout) response.cookies.set(logoutCookie, result.logout, { ...cookieOptions, maxAge: sessionAge });
      return response;
    } catch {
      console.error("[VRAC] Falha na confirmação do SSO.");
      return clear(text("Não foi possível confirmar a sessão. Entre novamente pelo Portal Administrativo.", 502), loginCookie);
    }
  } catch {
    console.error("[VRAC] SSO indisponível.");
    return text("A autenticação está indisponível.", 503);
  }
}

export async function POST(request: NextRequest, { params }: Context) {
  const { action } = await params;
  try {
    if (action !== "sair" || isDemo()) return text("Rota indisponível.", 404);
    const base = baseUrl();
    if (request.headers.get("origin") !== base.origin) return text("Origem inválida.", 403);
    const url = await logoutUrl(request.cookies.get(sessionCookie)?.value, request.cookies.get(logoutCookie)?.value)
      .catch(() => new URL("/vrac/auth/saiu", base));
    return clear(NextResponse.redirect(url, { status: 303, headers: privateHeaders }), sessionCookie, logoutCookie, loginCookie);
  } catch {
    return clear(text("A autenticação está indisponível.", 503), sessionCookie, logoutCookie, loginCookie);
  }
}
