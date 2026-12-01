import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import * as oidc from "openid-client";

export const sessionCookie = "__Secure-vrac-session";
export const loginCookie = "__Secure-vrac-login";
export const logoutCookie = "__Secure-vrac-logout";
export const sessionAge = 8 * 60 * 60;
export const loginAge = 10 * 60;
export const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax", path: "/vrac" } as const;
export const privateHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

type Login = { state: string; verifier: string; next: string };
export type DepartmentAccess = { departments: ReadonlySet<string> | null; key: string };
type Access = { status: "anonymous" | "forbidden" } | { status: "allowed"; scope: DepartmentAccess };
const unrestricted = { departments: null, key: "" };

export function isDemo() {
  const mode = process.env.VRAC_AUTH_MODE ?? "sso";
  if (mode === "sso") return false;
  if (mode === "demo" && ["synthetic-file", "synthetic"].includes(process.env.VRAC_DATA_MODE ?? "")) return true;
  throw new Error("Modo de autenticação inválido.");
}

function httpsUrl(value: string | undefined) {
  const url = new URL(value ?? "");
  if (url.protocol !== "https:" || url.username || url.password || url.hash || url.search) {
    throw new Error("Endereço de SSO inválido.");
  }
  return url;
}

export function baseUrl() {
  const url = httpsUrl(process.env.VRAC_BASE_URL);
  if (url.pathname !== "/") throw new Error("A URL base deve ser a origem HTTPS da aplicação.");
  return url;
}

function sessionKey() {
  const key = process.env.VRAC_SESSION_KEY;
  if (!key || !/^[a-f0-9]{64}$/iu.test(key)) throw new Error("Chave da sessão ausente ou inválida.");
  return Buffer.from(key, "hex");
}

let grantsCache: { raw: string; grants: Map<string, DepartmentAccess> } | undefined;
function grants() {
  const raw = process.env.VRAC_DEPARTMENT_GRANTS ?? "{}";
  if (grantsCache?.raw === raw) return grantsCache.grants;
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Permissões inválidas.");
  const grants = new Map<string, DepartmentAccess>();
  for (const [subject, values] of Object.entries(parsed)) {
    if (!subject.trim() || !Array.isArray(values) ||
        !values.every((value: unknown) => typeof value === "string" && /^(\*|[A-Z]{3})$/u.test(value)) ||
        (values.includes("*") && values.length !== 1)) throw new Error("Permissões inválidas.");
    if (!values.length) continue;
    const departments = [...new Set<string>(values)].sort();
    grants.set(subject, departments[0] === "*" ? unrestricted : { departments: new Set(departments), key: departments.join(",") });
  }
  grantsCache = { raw, grants };
  return grants;
}

export function seal(name: string, data: object, age: number) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sessionKey(), iv);
  cipher.setAAD(Buffer.from(name));
  const body = Buffer.concat([cipher.update(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + age })), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

function unseal<T>(name: string, value?: string): T | undefined {
  const key = sessionKey();
  if (!value || value.length > 3800 || !/^[A-Za-z0-9_-]+$/u.test(value)) return;
  try {
    const bytes = Buffer.from(value, "base64url");
    const cipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(name));
    cipher.setAuthTag(bytes.subarray(12, 28));
    const data = JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString("utf8"));
    if (typeof data.exp === "number" && data.exp > Date.now() / 1000) return data as T;
  } catch {
    return;
  }
}

export function readVracAccess(cookie?: string): Access {
  if (isDemo()) return { status: "allowed", scope: unrestricted };
  const session = unseal<{ sub: string }>(sessionCookie, cookie);
  if (!session) return { status: "anonymous" };
  const scope = grants().get(session.sub);
  return scope ? { status: "allowed", scope } : { status: "forbidden" };
}

export function safeReturn(value: string | null) {
  try {
    const base = new URL("https://vrac.invalid/");
    const url = new URL(value ?? "/vrac", base);
    if (url.origin === base.origin && (url.pathname === "/vrac" || url.pathname.startsWith("/vrac/")) &&
        !url.pathname.startsWith("/vrac/auth/") && !url.pathname.startsWith("/vrac/api/") &&
        !/%(?:2f|5c|25)/iu.test(url.pathname)) return url.pathname + url.search;
  } catch {
    return "/vrac";
  }
  return "/vrac";
}

let discovered: { key: string; value: Promise<oidc.Configuration> } | undefined;
function configuration() {
  const authority = httpsUrl(process.env.VRAC_OIDC_AUTHORITY);
  const client = process.env.VRAC_OIDC_CLIENT_ID?.trim();
  if (!client) throw new Error("Cliente OIDC não configurado.");
  const key = JSON.stringify([authority.href, client]);
  if (discovered?.key === key) return discovered.value;
  const value = oidc.discovery(authority, client, undefined, oidc.None(), {
    timeout: 10, execute: [oidc.enableNonRepudiationChecks],
  }).catch((error: unknown) => {
    if (discovered?.value === value) discovered = undefined;
    throw error;
  });
  discovered = { key, value };
  return value;
}

const callbackUrl = () => new URL("/vrac/auth/callback", baseUrl());
export async function beginLogin(next: string | null) {
  sessionKey();
  grants();
  const state = oidc.randomState();
  const verifier = oidc.randomPKCECodeVerifier();
  const url = oidc.buildAuthorizationUrl(await configuration(), {
    response_type: "code", scope: "openid profile allow:PORTALADM", redirect_uri: callbackUrl().href,
    state, code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: "S256",
  });
  const login = seal(loginCookie, { state, verifier, next: safeReturn(next) }, loginAge);
  return { url, login };
}

export async function completeLogin(query: URLSearchParams, cookie?: string) {
  const login = unseal<Login>(loginCookie, cookie);
  if (!login || query.getAll("state").length !== 1 || query.getAll("code").length !== 1 ||
      query.get("state") !== login.state || query.has("error") || !query.get("code")) {
    return { status: "invalid" } as const;
  }
  const config = await configuration();
  const callback = callbackUrl();
  callback.search = query.toString();
  const tokens = await oidc.authorizationCodeGrant(config, callback, {
    expectedState: login.state, pkceCodeVerifier: login.verifier, idTokenExpected: true,
  });
  const subject = tokens.claims()?.sub;
  if (!subject) return { status: "invalid" } as const;
  const identity = await oidc.fetchUserInfo(config, tokens.access_token, subject);
  if (identity.sub !== subject) return { status: "invalid" } as const;
  if (!grants().has(subject)) return { status: "denied" } as const;
  const session = seal(sessionCookie, { sub: subject }, sessionAge);
  const logout = tokens.id_token && tokens.id_token.length <= 2600
    ? seal(logoutCookie, { token: tokens.id_token, sub: subject }, sessionAge) : undefined;
  return { status: "ok", session, logout, next: safeReturn(login.next) } as const;
}

export async function logoutUrl(session?: string, logout?: string) {
  const redirect = new URL("/vrac/auth/saiu", baseUrl());
  const identity = unseal<{ sub: string }>(sessionCookie, session);
  const hint = unseal<{ sub: string; token: string }>(logoutCookie, logout);
  if (!identity) return redirect;
  const config = await configuration();
  if (!config.serverMetadata().end_session_endpoint) return redirect;
  return oidc.buildEndSessionUrl(config, {
    post_logout_redirect_uri: redirect.href,
    client_id: config.clientMetadata().client_id,
    ...(hint?.sub === identity.sub ? { id_token_hint: hint.token } : {}),
  });
}
