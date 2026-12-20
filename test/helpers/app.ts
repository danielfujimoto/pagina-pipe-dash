import app from "../../worker/index.ts";
import type { Env } from "../../worker/env.ts";
import { hashPassword } from "../../worker/lib/crypto.ts";
import { createDb } from "./d1.ts";

export const PASSWORD = "senha-forte-de-teste";
export const ORIGIN = "https://pagina.exemplo.workers.dev";

type Init = RequestInit & { json?: unknown; as?: "human" | "none"; origin?: string | null; base?: string };

/** The Worker with a real SQLite D1 (the migrations applied) and the login secrets. */
export async function setup() {
  const { db, sqlite } = createDb();
  const env: Env = { DB: db, JWT_SECRET: "jwt-secret-123", ADMIN_PASS_HASH: await hashPassword(PASSWORD) };
  const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;

  async function request(path: string, init: Init = {}) {
    const base = init.base ?? ORIGIN;
    const headers = new Headers(init.headers);
    if (init.json !== undefined) headers.set("content-type", "application/json");
    const method = init.method ?? (init.json !== undefined || init.body ? "POST" : "GET");
    // Browsers send Origin on every write; tests do the same unless told otherwise.
    if (method !== "GET" && init.origin !== null) headers.set("origin", init.origin ?? new URL(base).origin);
    if (init.as === "human") headers.set("cookie", await sessionCookie(base));
    return app.fetch(
      new Request(`${base}${path}`, { method, headers, body: init.json !== undefined ? JSON.stringify(init.json) : init.body }),
      env,
      ctx,
    );
  }

  const cookies = new Map<string, string>();
  async function sessionCookie(base: string) {
    const cached = cookies.get(base);
    if (cached) return cached;
    const response = await app.fetch(
      new Request(`${base}/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: new URL(base).origin },
        body: JSON.stringify({ password: PASSWORD }),
      }),
      env,
      ctx,
    );
    const cookie = (response.headers.get("set-cookie") ?? "").split(";")[0]!;
    cookies.set(base, cookie);
    return cookie;
  }

  /** Fills the capture page, as the browser does. */
  async function lead(body: Record<string, unknown>, ip = "203.0.113.10") {
    return request("/api/public/lead", { json: body, headers: { "cf-connecting-ip": ip } });
  }

  return { env, sqlite, request, lead };
}
