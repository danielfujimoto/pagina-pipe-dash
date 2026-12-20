import { Hono } from "hono";
import { parseLead } from "../domain/lead.ts";
import { deriveOrigem } from "../domain/origin.ts";
import type { AppEnv } from "../env.ts";
import { sha256Hex } from "../lib/crypto.ts";
import { jsonBody } from "../lib/http.ts";
import { registerLead } from "../services/leads.ts";

/** What the capture page calls. No login: everything here is meant for anyone. */
export const publicApi = new Hono<AppEnv>();

const HITS_PER_HOUR = 10;
/** Forms per hour from all connections together: a flood can't bury the real leads or eat the free plan. */
const HITS_PER_HOUR_ALL = 300;

publicApi.post("/lead", async (c) => {
  const body = await jsonBody(c);
  // The hidden field only robots fill in. They get a normal-looking answer and nothing is stored.
  if (typeof body.empresa_site === "string" && body.empresa_site.trim()) return c.json({ ok: true });

  const parsed = parseLead(body);
  if ("error" in parsed) return c.json({ error: parsed.error }, 400);

  const now = Date.now();
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  const ipHash = (await sha256Hex(`pagina-pipe-dash:${ip}`)).slice(0, 32);
  const since = now - 3_600_000;
  const hit = await c.env.DB.prepare(
    `INSERT INTO lead_hits (ip_hash, at)
     SELECT ?, ?
     WHERE (SELECT COUNT(*) FROM lead_hits WHERE ip_hash = ? AND at > ?) < ?
       AND (SELECT COUNT(*) FROM lead_hits WHERE at > ?) < ?`,
  ).bind(ipHash, now, ipHash, since, HITS_PER_HOUR, since, HITS_PER_HOUR_ALL).run();
  if (hit.meta.changes === 0) {
    return c.json({ error: "Muitos envios seguidos. Tente de novo mais tarde." }, 429);
  }

  const { lead } = parsed;
  const origem = deriveOrigem({
    utm_source: lead.utm.utm_source,
    utm_medium: lead.utm.utm_medium,
    fbclid: lead.fbclid,
    gclid: lead.gclid,
    referrer: lead.referrer,
    selfHost: new URL(c.req.url).host,
  });
  await registerLead(c.env.DB, lead, origem, now);
  return c.json({ ok: true });
});

publicApi.get("/health", (c) => c.json({ ok: true }));
