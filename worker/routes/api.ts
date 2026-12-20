import { Hono } from "hono";
import { aggregateDash, type DashLead, periodOf, periodStartBound, timeZoneOf } from "../domain/dash.ts";
import { clip } from "../domain/lead.ts";
import { planMove } from "../domain/stages.ts";
import type { AppEnv } from "../env.ts";
import { jsonBody, Refusal } from "../lib/http.ts";
import { requestSession } from "../lib/session.ts";
import { applyMove, CARD_COLUMNS, deleteLead, leadById } from "../services/leads.ts";

/** The panel's API. Everything here needs the owner's login (the session cookie). */
export const api = new Hono<AppEnv>();

api.use("*", async (c, next) => {
  const session = await requestSession(c.req.raw, c.env.JWT_SECRET);
  if (!session) return c.json({ error: "Unauthorized" }, 401);
  return next();
});

async function requireLead(db: D1Database, id: string) {
  const lead = await leadById(db, id);
  if (!lead) throw new Refusal(404, "Card não encontrado.");
  return lead;
}

/** One cheap number the panel polls: it reloads only when a lead changed (a one-row read). */
api.get("/changes", async (c) => {
  const row = await c.env.DB.prepare(`SELECT value AS v FROM meta WHERE key = 'version'`).first<{ v: number }>();
  return c.json({ v: row?.v ?? 0 });
});

const PIPE_LIMIT = 1000;

/** The pipe: the most recent cards of every stage. */
api.get("/pipe", async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT ${CARD_COLUMNS} FROM leads ORDER BY created_at DESC LIMIT ?`)
    .bind(PIPE_LIMIT + 1)
    .all();
  return c.json({ leads: results.slice(0, PIPE_LIMIT), truncated: results.length > PIPE_LIMIT });
});

/** A card with everything: UTMs, notes and its history. */
api.get("/leads/:id", async (c) => {
  const lead = await requireLead(c.env.DB, c.req.param("id"));
  const { results } = await c.env.DB.prepare(
    `SELECT kind, from_stage, to_stage, sale_cents, at FROM lead_history WHERE lead_id = ? ORDER BY at DESC, id DESC LIMIT 100`,
  )
    .bind(lead.id)
    .all();
  const { phone_key: _key, ...visible } = lead;
  return c.json({ lead: visible, history: results });
});

/** Changes from the panel: the stage (with the sale value for Vendeu), the value alone, the name, the notes. */
api.patch("/leads/:id", async (c) => {
  const lead = await requireLead(c.env.DB, c.req.param("id"));
  const body = await jsonBody(c);
  const now = Date.now();

  const sets: string[] = [];
  const values: unknown[] = [];
  if (body.name !== undefined) {
    const name = clip(body.name, 80)?.replace(/\s+/g, " ");
    if (!name || name.length < 2) throw new Refusal(400, "Nome de 2 a 80 caracteres.");
    sets.push("name = ?");
    values.push(name);
  }
  if (body.notes !== undefined) {
    if (body.notes !== null && (typeof body.notes !== "string" || body.notes.length > 5000)) {
      throw new Refusal(400, "Anotações de até 5.000 caracteres.");
    }
    sets.push("notes = ?");
    values.push(typeof body.notes === "string" && body.notes.trim() ? body.notes : null);
  }

  const move = body.stage !== undefined || body.sale_cents !== undefined ? planMove(lead, body.stage, body.sale_cents) : ({ kind: "none" } as const);
  if ("error" in move) throw new Refusal(400, move.error);

  if (sets.length > 0) {
    await c.env.DB.prepare(`UPDATE leads SET ${sets.join(", ")}, updated_at = ? WHERE id = ?`).bind(...values, now, lead.id).run();
  }
  await applyMove(c.env.DB, lead, move, now);
  return c.json({ ok: true });
});

/** "Apagar do pipe": for test data and mistakes. */
api.delete("/leads/:id", async (c) => {
  const lead = await requireLead(c.env.DB, c.req.param("id"));
  await deleteLead(c.env.DB, lead.id);
  return c.json({ ok: true });
});

/** The dash for the last 7, 30 or 90 days, in the browser's time zone. */
api.get("/dash", async (c) => {
  const now = Date.now();
  const days = periodOf(c.req.query("days"));
  const timeZone = timeZoneOf(c.req.query("tz"));
  const { results } = await c.env.DB.prepare(`SELECT created_at, origem, stage, sale_cents FROM leads WHERE created_at >= ? LIMIT 100000`)
    .bind(periodStartBound(now, days))
    .all<DashLead>();
  return c.json(aggregateDash(results, { now, days, timeZone }));
});
