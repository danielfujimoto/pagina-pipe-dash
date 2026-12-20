import type { LeadInput } from "../domain/lead.ts";
import type { Origem } from "../domain/origin.ts";
import { phoneKey } from "../domain/phone.ts";
import type { Move, Stage } from "../domain/stages.ts";

export type LeadRow = {
  id: string;
  name: string;
  phone: string;
  phone_key: string;
  procura: string | null;
  origem: Origem;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  fbclid: string | null;
  gclid: string | null;
  referrer: string | null;
  page_path: string | null;
  stage: Stage;
  sale_cents: number | null;
  notes: string | null;
  submissions: number;
  stage_changed_at: number;
  created_at: number;
  updated_at: number;
};

/** The columns a card on the pipe needs. */
export const CARD_COLUMNS = "id, name, phone, procura, origem, stage, sale_cents, submissions, stage_changed_at, created_at, updated_at";

export async function leadById(db: D1Database, id: string) {
  return db.prepare(`SELECT * FROM leads WHERE id = ?`).bind(id).first<LeadRow>();
}

/** The public form can create a card. Only the authenticated panel can edit an existing one. */
export async function registerLead(db: D1Database, lead: LeadInput, origem: Origem, now: number) {
  const id = crypto.randomUUID();
  await db.batch([
    db
      .prepare(
        `INSERT INTO leads (id, name, phone, phone_key, procura, origem, utm_source, utm_medium, utm_campaign, utm_content, utm_term,
           fbclid, gclid, referrer, page_path, stage, stage_changed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'novo', ?, ?, ?)
         ON CONFLICT(phone_key) DO NOTHING`,
      )
      .bind(
        id,
        lead.name,
        lead.phone,
        phoneKey(lead.phone),
        lead.procura,
        origem,
        lead.utm.utm_source ?? null,
        lead.utm.utm_medium ?? null,
        lead.utm.utm_campaign ?? null,
        lead.utm.utm_content ?? null,
        lead.utm.utm_term ?? null,
        lead.fbclid,
        lead.gclid,
        lead.referrer,
        lead.pagePath,
        now,
        now,
        now,
      ),
    db.prepare(
      `INSERT INTO lead_history (lead_id, kind, to_stage, at)
       SELECT id, 'entrou', 'novo', ? FROM leads WHERE id = ?`,
    ).bind(now, id),
  ]);
}

/** Applies a planned move (domain/stages.ts) with its line in the history, in one batch. */
export async function applyMove(db: D1Database, lead: LeadRow, move: Exclude<Move, { error: string }>, now: number) {
  if (move.kind === "none") return;
  if (move.kind === "value") {
    await db.batch([
      db.prepare(`UPDATE leads SET sale_cents = ?, updated_at = ? WHERE id = ?`).bind(move.saleCents, now, lead.id),
      db
        .prepare(`INSERT INTO lead_history (lead_id, kind, from_stage, to_stage, sale_cents, at) VALUES (?, 'valor', 'vendeu', 'vendeu', ?, ?)`)
        .bind(lead.id, move.saleCents, now),
    ]);
    return;
  }
  await db.batch([
    db
      .prepare(`UPDATE leads SET stage = ?, sale_cents = ?, stage_changed_at = ?, updated_at = ? WHERE id = ?`)
      .bind(move.to, move.saleCents, now, now, lead.id),
    db
      .prepare(`INSERT INTO lead_history (lead_id, kind, from_stage, to_stage, sale_cents, at) VALUES (?, 'etapa', ?, ?, ?, ?)`)
      .bind(lead.id, lead.stage, move.to, move.saleCents, now),
  ]);
}

/** Deletes the card and its history. For test data and mistakes; there is no undo. */
export async function deleteLead(db: D1Database, id: string) {
  await db.batch([
    db.prepare(`DELETE FROM lead_history WHERE lead_id = ?`).bind(id),
    db.prepare(`DELETE FROM leads WHERE id = ?`).bind(id),
  ]);
}
