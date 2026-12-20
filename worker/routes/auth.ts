import { Hono } from "hono";
import type { AppEnv } from "../env.ts";
import { sha256Hex, verifyPassword } from "../lib/crypto.ts";
import { jsonBody } from "../lib/http.ts";
import { clearedSessionCookie, requestSession, sessionCookie, signSession } from "../lib/session.ts";

export const auth = new Hono<AppEnv>();

const LOCKOUT_WINDOW_MS = 15 * 60_000;
/** Wrong passwords from one connection before it waits 15 minutes. */
const LOCKOUT_ATTEMPTS = 10;

auth.post("/login", async (c) => {
  if (!c.env.ADMIN_PASS_HASH || !c.env.JWT_SECRET) return c.json({ error: "Login não configurado (npm run secrets)." }, 503);
  const now = Date.now();
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  const ipHash = (await sha256Hex(`pagina-pipe-dash:login:${ip}`)).slice(0, 32);
  // Reserve a slot atomically. A blocked request does not extend its connection's lockout.
  const attempt = await c.env.DB.prepare(
    `INSERT INTO login_failures (at, ip_hash)
     SELECT ?, ?
     WHERE (SELECT COUNT(*) FROM login_failures WHERE ip_hash = ? AND at > ?) < ?
     RETURNING rowid AS id`,
  ).bind(now, ipHash, ipHash, now - LOCKOUT_WINDOW_MS, LOCKOUT_ATTEMPTS).first<{ id: number }>();
  if (!attempt) {
    return c.json({ error: "Muitas tentativas. Espere 15 minutos." }, 429);
  }

  const body = await jsonBody(c).catch(() => ({}) as Record<string, unknown>);
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  if (!password || !(await verifyPassword(password, c.env.ADMIN_PASS_HASH))) {
    return c.json({ error: "Senha incorreta." }, 401);
  }
  await c.env.DB.prepare(`DELETE FROM login_failures WHERE rowid = ?`).bind(attempt.id).run();
  c.header("set-cookie", sessionCookie(new URL(c.req.url), await signSession(c.env.JWT_SECRET, now)));
  return c.json({ ok: true });
});

auth.post("/logout", (c) => {
  c.header("set-cookie", clearedSessionCookie(new URL(c.req.url)));
  return c.json({ ok: true });
});

auth.get("/me", async (c) => {
  const session = await requestSession(c.req.raw, c.env.JWT_SECRET);
  // 200 either way: "not logged in yet" is an answer, not an error (no red line in the browser console).
  return c.json({ authed: Boolean(session) });
});
