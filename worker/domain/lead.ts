import { canonicalPhone } from "./phone.ts";

export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;
export type UtmKey = (typeof UTM_KEYS)[number];

export type LeadInput = {
  name: string;
  phone: string;
  procura: string | null;
  utm: Partial<Record<UtmKey, string>>;
  fbclid: string | null;
  gclid: string | null;
  referrer: string | null;
  pagePath: string | null;
};

/** Trimmed text up to `max` characters, or null when empty. Control characters become spaces. */
export function clip(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const text = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, " ").trim();
  return text ? text.slice(0, max) : null;
}

/** Validates what the capture page sent. Returns the lead, or an error in Portuguese for the person filling it. */
export function parseLead(body: Record<string, unknown>): { lead: LeadInput } | { error: string } {
  const name = clip(body.nome, 80)?.replace(/\s+/g, " ") ?? null;
  if (!name || name.length < 2) return { error: "Escreva o seu nome." };
  const phone = canonicalPhone(body.whatsapp);
  if (!phone) return { error: "Confira o seu WhatsApp, com DDD." };
  if (typeof body.procura === "string" && body.procura.trim().length > 1000) {
    return { error: "Conte em até 1.000 caracteres o que você procura." };
  }
  const utm: LeadInput["utm"] = {};
  for (const key of UTM_KEYS) {
    const value = clip(body[key], 200);
    if (value) utm[key] = value;
  }
  return {
    lead: {
      name,
      phone,
      procura: clip(body.procura, 1000),
      utm,
      fbclid: clip(body.fbclid, 300),
      gclid: clip(body.gclid, 300),
      referrer: clip(body.referrer, 500),
      pagePath: clip(body.page, 300),
    },
  };
}
