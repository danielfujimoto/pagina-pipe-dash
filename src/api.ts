import type { Dash } from "../worker/domain/dash.ts";
import type { Origem } from "../worker/domain/origin.ts";
import type { Stage } from "../worker/domain/stages.ts";

export type { Dash, Origem, Stage };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** JSON in, JSON out, the session cookie along. A 401 sends the panel back to the login. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(path, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (response.status === 401 && path !== "/auth/login") window.dispatchEvent(new Event("painel:unauthorized"));
  if (!response.ok) throw new ApiError(response.status, data?.error ?? `Erro ${response.status}`);
  return data as T;
}

export type Card = {
  id: string;
  name: string;
  phone: string;
  procura: string | null;
  origem: Origem;
  stage: Stage;
  sale_cents: number | null;
  submissions: number;
  stage_changed_at: number;
  created_at: number;
  updated_at: number;
};

export type Pipe = { leads: Card[]; truncated: boolean };

export type Lead = Card & {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  fbclid: string | null;
  gclid: string | null;
  referrer: string | null;
  page_path: string | null;
  notes: string | null;
};

export type HistoryRow = {
  kind: "entrou" | "reenvio" | "etapa" | "valor";
  from_stage: Stage | null;
  to_stage: Stage | null;
  sale_cents: number | null;
  at: number;
};

export type LeadDetail = { lead: Lead; history: HistoryRow[] };

/** Moves a card. Vendeu needs the value, in cents. */
export function moveLead(id: string, stage: Stage, saleCents?: number) {
  return api(`/api/leads/${id}`, { method: "PATCH", body: saleCents === undefined ? { stage } : { stage, sale_cents: saleCents } });
}
