import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../env.ts";

/** A refusal the panel or the page shows as is: a status and a sentence in Portuguese. */
export class Refusal extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 413 | 415 | 429 | 503;
  constructor(status: Refusal["status"], message: string) {
    super(message);
    this.status = status;
  }
}

type Body = Record<string, unknown>;
export const MAX_JSON_BYTES = 16_384;

/** A JSON object body, or a 400. Bodies are small here: anything above 16 KB is refused. */
export async function jsonBody(c: { req: { header: (name: string) => string | undefined; text: () => Promise<string> } }): Promise<Body> {
  const length = Number(c.req.header("content-length") ?? 0);
  if (length > MAX_JSON_BYTES) throw new Refusal(413, "Envio grande demais.");
  const text = await c.req.text().catch(() => "");
  if (text.length > MAX_JSON_BYTES) throw new Refusal(413, "Envio grande demais.");
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Refusal(400, "Envio inválido.");
  return body as Body;
}

/**
 * On every Worker answer: no caching of private data, no sniffing, no framing.
 * The pages get the same headers from public/_headers.
 */
export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.header("cache-control", "no-store");
  c.header("x-content-type-options", "nosniff");
  c.header("x-frame-options", "DENY");
  c.header("referrer-policy", "strict-origin-when-cross-origin");
  // Once a browser has seen the site over https, it never goes back to plain http (own domain included).
  if (new URL(c.req.url).protocol === "https:") c.header("strict-transport-security", "max-age=31536000");
};

/**
 * A browser that sends a write from another site is refused, whatever cookie it
 * carries (defense in depth on top of SameSite=Strict). Requests without an
 * Origin header (curl, scripts) carry no browser cookie to abuse.
 */
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD" || c.req.method === "OPTIONS") return next();
  const origin = c.req.header("origin");
  if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: "Origem não permitida." }, 403);
  return next();
};
