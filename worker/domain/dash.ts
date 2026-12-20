import { ORIGENS, type Origem } from "./origin.ts";
import { STAGES, type Stage } from "./stages.ts";

/**
 * The dash: the leads that arrived in the last N days (today included, in the
 * owner's time zone) and where each one is now. Everything is counted from the
 * same set of leads, so the numbers add up: the stages sum to the leads, Vendeu
 * is the number of sales, the total is the sum of their values.
 */
export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];
export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

export function periodOf(value: unknown): Period {
  const days = Number(value);
  return (PERIODS as readonly number[]).includes(days) ? (days as Period) : 30;
}

/** The time zone the browser sent, if the runtime knows it; otherwise São Paulo. */
export function timeZoneOf(value: unknown) {
  const zone = typeof value === "string" ? value.trim().slice(0, 64) : "";
  if (!zone) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** "2026-11-26": the calendar day of an instant in a time zone. */
export function dayKey(ms: number, timeZone: string) {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
    formatters.set(timeZone, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(ms).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** The N calendar days ending today, oldest first. Calendar arithmetic, so daylight saving never skips a day. */
export function periodDays(now: number, days: number, timeZone: string) {
  const [year, month, day] = dayKey(now, timeZone).split("-").map(Number) as [number, number, number];
  const keys: string[] = [];
  for (let back = days - 1; back >= 0; back -= 1) {
    keys.push(new Date(Date.UTC(year, month - 1, day - back)).toISOString().slice(0, 10));
  }
  return keys;
}

/** A lower bound in ms that surely covers the period: the SQL filter; dayKey decides exactly. */
export function periodStartBound(now: number, days: number) {
  return now - (days + 1) * 86_400_000;
}

export type DashLead = { created_at: number; origem: Origem; stage: Stage; sale_cents: number | null };

export type Dash = {
  days: number;
  time_zone: string;
  from: string;
  to: string;
  leads: number;
  by_day: Array<{ day: string; leads: number }>;
  by_origem: Array<{ origem: Origem; label: string; leads: number }>;
  by_stage: Record<Stage, number>;
  vendas: number;
  vendido_cents: number;
  /** Vendeu ÷ leads, 0 to 1; null with no leads. */
  conversao: number | null;
  /** Total sold ÷ number of sales, in cents; null with no sales. */
  ticket_cents: number | null;
};

export function aggregateDash(rows: DashLead[], { now, days, timeZone }: { now: number; days: number; timeZone: string }): Dash {
  const keys = periodDays(now, days, timeZone);
  const perDay = new Map(keys.map((key) => [key, 0]));
  const perOrigem = new Map<Origem, number>();
  const perStage = Object.fromEntries(STAGES.map((stage) => [stage, 0])) as Record<Stage, number>;
  let leads = 0;
  let vendas = 0;
  let vendido = 0;

  for (const row of rows) {
    const key = dayKey(row.created_at, timeZone);
    const count = perDay.get(key);
    if (count === undefined) continue; // before the period, or a clock in the future
    perDay.set(key, count + 1);
    leads += 1;
    perOrigem.set(row.origem, (perOrigem.get(row.origem) ?? 0) + 1);
    perStage[row.stage] += 1;
    if (row.stage === "vendeu") {
      vendas += 1;
      vendido += row.sale_cents ?? 0;
    }
  }

  const byOrigem = [...perOrigem.entries()]
    .map(([origem, count]) => ({ origem, label: ORIGENS[origem], leads: count }))
    .sort((a, b) => b.leads - a.leads || a.label.localeCompare(b.label, "pt-BR"));

  return {
    days,
    time_zone: timeZone,
    from: keys[0]!,
    to: keys[keys.length - 1]!,
    leads,
    by_day: keys.map((day) => ({ day, leads: perDay.get(day) ?? 0 })),
    by_origem: byOrigem,
    by_stage: perStage,
    vendas,
    vendido_cents: vendido,
    conversao: leads > 0 ? vendas / leads : null,
    ticket_cents: vendas > 0 ? Math.round(vendido / vendas) : null,
  };
}
