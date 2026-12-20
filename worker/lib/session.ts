import { base64UrlToBytes, bytesToBase64Url, hmacSha256, safeEqual } from "./crypto.ts";

/**
 * The owner's login session: an HS256 JWT kept in an HttpOnly, SameSite=Strict
 * cookie, never in localStorage. There is one user and no users table.
 *
 * Online the cookie is `__Host-` and Secure. On the owner's own computer
 * (http://localhost, `npm run local`) some browsers drop Secure cookies, so
 * there it has another name and no Secure flag. Only a loopback address gets
 * that variant.
 */
export const SESSION_COOKIE = "__Host-ppd_session";
export const LOCAL_SESSION_COOKIE = "ppd_session_local";
export const SESSION_DAYS = 7;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

type SessionPayload = { sub: "admin"; role: "human"; exp: number };

/** http://localhost, 127.0.0.1 or [::1]: the dev server on this computer. */
export function isLocalHttp(url: URL) {
  return url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

export function cookieName(url: URL) {
  return isLocalHttp(url) ? LOCAL_SESSION_COOKIE : SESSION_COOKIE;
}

function encodePart(value: unknown) {
  return bytesToBase64Url(encoder.encode(JSON.stringify(value)));
}

export async function signSession(secret: string, now = Date.now()) {
  const header = encodePart({ alg: "HS256", typ: "JWT" });
  const body = encodePart({ sub: "admin", role: "human", exp: Math.floor(now / 1000) + SESSION_DAYS * 86_400 });
  const signature = bytesToBase64Url(await hmacSha256(secret, `${header}.${body}`));
  return `${header}.${body}.${signature}`;
}

export async function verifySession(token: string | undefined, secret: string | undefined, now = Date.now()) {
  if (!token || !secret) return null;
  const [header, body, signature] = token.split(".");
  if (!header || !body || !signature) return null;
  const expected = bytesToBase64Url(await hmacSha256(secret, `${header}.${body}`));
  if (!safeEqual(signature, expected)) return null;
  try {
    const head = JSON.parse(decoder.decode(base64UrlToBytes(header))) as { alg?: unknown };
    if (head.alg !== "HS256") return null;
    const payload = JSON.parse(decoder.decode(base64UrlToBytes(body))) as Partial<SessionPayload>;
    if (payload.sub !== "admin" || payload.role !== "human") return null;
    if (!Number.isInteger(payload.exp) || payload.exp! <= Math.floor(now / 1000)) return null;
    return payload as SessionPayload;
  } catch {
    return null;
  }
}

export function sessionCookie(url: URL, token: string) {
  const secure = isLocalHttp(url) ? "" : " Secure;";
  return `${cookieName(url)}=${token}; Path=/; HttpOnly;${secure} SameSite=Strict; Max-Age=${SESSION_DAYS * 86_400}`;
}

export function clearedSessionCookie(url: URL) {
  const secure = isLocalHttp(url) ? "" : " Secure;";
  return `${cookieName(url)}=; Path=/; HttpOnly;${secure} SameSite=Strict; Max-Age=0`;
}

export function readCookie(header: string | undefined, name: string) {
  for (const part of (header ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return undefined;
}

/** The session of this request, if its cookie is valid. */
export function requestSession(request: Request, secret: string | undefined) {
  const url = new URL(request.url);
  return verifySession(readCookie(request.headers.get("cookie") ?? undefined, cookieName(url)), secret);
}
