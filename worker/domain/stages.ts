import { validCents } from "./money.ts";

/** The pipe's four columns, in order. They are fixed: the schema checks them too. */
export const STAGES = ["novo", "em_conversa", "vendeu", "perdido"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_NAMES: Record<Stage, string> = {
  novo: "Novo",
  em_conversa: "Em conversa",
  vendeu: "Vendeu",
  perdido: "Perdido",
};

export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

export type Move =
  | { kind: "none" }
  | { kind: "stage"; to: Stage; saleCents: number | null }
  | { kind: "value"; saleCents: number }
  | { error: string };

/**
 * What a change asked by the panel does to a card. Rules:
 * - moving to Vendeu needs the sale value (a positive amount);
 * - leaving Vendeu clears the value, so the dash never counts a sale that isn't;
 * - a value alone changes only a card that is in Vendeu.
 */
export function planMove(current: { stage: Stage; sale_cents: number | null }, to: unknown, sale: unknown): Move {
  const target = to === undefined ? current.stage : to;
  if (!isStage(target)) return { error: "Etapa não existe." };
  const cents = sale === undefined || sale === null ? null : validCents(sale);
  if (sale !== undefined && sale !== null && cents === null) return { error: "Valor da venda inválido." };

  if (target === "vendeu") {
    if (current.stage === "vendeu") {
      if (cents === null || cents === current.sale_cents) return { kind: "none" };
      return { kind: "value", saleCents: cents };
    }
    if (cents === null) return { error: "Diga o valor da venda." };
    return { kind: "stage", to: "vendeu", saleCents: cents };
  }
  if (cents !== null) return { error: "Só um card em Vendeu tem valor de venda." };
  if (target === current.stage) return { kind: "none" };
  return { kind: "stage", to: target, saleCents: null };
}
