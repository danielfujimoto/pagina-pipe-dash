import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregateDash, dayKey, type DashLead, periodDays, periodOf, timeZoneOf } from "../worker/domain/dash.ts";
import { parseLead } from "../worker/domain/lead.ts";
import { parseReais, validCents } from "../worker/domain/money.ts";
import { deriveOrigem } from "../worker/domain/origin.ts";
import { canonicalPhone, phoneKey } from "../worker/domain/phone.ts";
import { planMove } from "../worker/domain/stages.ts";

test("phones typed in the form become digits with 55", () => {
  assert.equal(canonicalPhone("(11) 98765-4321"), "5511987654321");
  assert.equal(canonicalPhone("11 3333-4444"), "551133334444");
  assert.equal(canonicalPhone("+55 21 99999-0000"), "5521999990000");
  assert.equal(canonicalPhone("+351 912 345 678"), "351912345678");
  assert.equal(canonicalPhone("12345"), null);
  assert.equal(canonicalPhone("(00) 98765-4321"), null);
  assert.equal(phoneKey("5511987654321"), phoneKey("551187654321"), "with and without the 9 are the same person");
});

test("the form: name and WhatsApp are required, the rest is clipped and optional", () => {
  assert.deepEqual(parseLead({ nome: "A", whatsapp: "11987654321" }), { error: "Escreva o seu nome." });
  assert.deepEqual(parseLead({ nome: "Ana Teste", whatsapp: "123" }), { error: "Confira o seu WhatsApp, com DDD." });
  assert.deepEqual(parseLead({ nome: "Ana Teste", whatsapp: "11987654321", procura: "x".repeat(1001) }), {
    error: "Conte em até 1.000 caracteres o que você procura.",
  });
  const ok = parseLead({
    nome: "  Ana   Teste ",
    whatsapp: "(11) 98765-4321",
    procura: "  Um orçamento\u0000 ",
    utm_source: "facebook",
    utm_medium: "cpc",
    utm_campaign: "x".repeat(300),
    fbclid: "IwAR-teste",
    referrer: "",
    page: "/",
    extra: "ignored",
  });
  assert.ok("lead" in ok);
  assert.equal(ok.lead.name, "Ana Teste");
  assert.equal(ok.lead.phone, "5511987654321");
  assert.equal(ok.lead.procura, "Um orçamento");
  assert.equal(ok.lead.utm.utm_campaign?.length, 200);
  assert.equal(ok.lead.fbclid, "IwAR-teste");
  assert.equal(ok.lead.referrer, null);
  assert.equal(ok.lead.gclid, null);
  assert.equal(parseLead({ nome: { toString: () => "Ana" }, whatsapp: "11987654321" }).hasOwnProperty("error"), true, "only strings");
});

test("where the lead came from, in words", () => {
  const self = "pagina.exemplo.com.br";
  const cases: Array<[Parameters<typeof deriveOrigem>[0], string]> = [
    [{ utm_source: "facebook", utm_medium: "cpc" }, "meta_ads"],
    [{ utm_source: "ig", utm_medium: "paid_social" }, "meta_ads"],
    [{ utm_source: "Meta", utm_medium: "Paid" }, "meta_ads"],
    [{ fbclid: "IwAR123" }, "meta_ads"],
    [{ fbclid: "IwAR123", referrer: "https://l.instagram.com/" }, "instagram"],
    [{ gclid: "Cj0K" }, "google_ads"],
    [{ utm_source: "google", utm_medium: "cpc" }, "google_ads"],
    [{ utm_source: "google", utm_medium: "organic" }, "google_organico"],
    [{ utm_source: "instagram", utm_medium: "bio" }, "instagram"],
    [{ utm_source: "whatsapp" }, "direto"],
    [{ utm_source: "tiktok", utm_medium: "cpc" }, "outro"],
    [{ utm_source: "newsletter-parceiro" }, "outro"],
    [{ referrer: "https://www.google.com.br/" }, "google_organico"],
    [{ referrer: "https://www.instagram.com/suaempresa" }, "instagram"],
    [{ referrer: "https://blog.parceiro.com/post" }, "outro"],
    [{ referrer: `https://${self}/obrigado`, selfHost: self }, "direto"],
    [{ referrer: "isto não é url" }, "direto"],
    [{}, "direto"],
  ];
  for (const [input, expected] of cases) assert.equal(deriveOrigem(input), expected, JSON.stringify(input));
});

test("money typed the Brazilian way", () => {
  assert.equal(parseReais("1.500,00"), 150000);
  assert.equal(parseReais("R$ 1.500"), 150000);
  assert.equal(parseReais("1500"), 150000);
  assert.equal(parseReais("1500,5"), 150050);
  assert.equal(parseReais("97.90"), 9790);
  assert.equal(parseReais("1.234.567,89"), 123456789);
  for (const bad of ["", "0", "0,00", "-10", "abc", "1,2,3", "12.34.56", "1.50,00", "1,234"]) assert.equal(parseReais(bad), null, bad);
  assert.equal(validCents(150000), 150000);
  assert.equal(validCents("150000"), 150000);
  for (const bad of [0, -1, 1.5, "1.5", null, 1e15]) assert.equal(validCents(bad), null, String(bad));
});

test("moving a card: Vendeu needs the value, leaving Vendeu clears it", () => {
  const novo = { stage: "novo" as const, sale_cents: null };
  const vendeu = { stage: "vendeu" as const, sale_cents: 50000 };
  assert.deepEqual(planMove(novo, "em_conversa", undefined), { kind: "stage", to: "em_conversa", saleCents: null });
  assert.deepEqual(planMove(novo, "vendeu", undefined), { error: "Diga o valor da venda." });
  assert.deepEqual(planMove(novo, "vendeu", 0), { error: "Valor da venda inválido." });
  assert.deepEqual(planMove(novo, "vendeu", 150000), { kind: "stage", to: "vendeu", saleCents: 150000 });
  assert.deepEqual(planMove(novo, "novo", undefined), { kind: "none" });
  assert.deepEqual(planMove(novo, "ganhou", undefined), { error: "Etapa não existe." });
  assert.deepEqual(planMove(novo, "perdido", 100), { error: "Só um card em Vendeu tem valor de venda." });
  assert.deepEqual(planMove(novo, undefined, 100), { error: "Só um card em Vendeu tem valor de venda." });
  assert.deepEqual(planMove(vendeu, "perdido", undefined), { kind: "stage", to: "perdido", saleCents: null });
  assert.deepEqual(planMove(vendeu, "vendeu", 70000), { kind: "value", saleCents: 70000 });
  assert.deepEqual(planMove(vendeu, undefined, 70000), { kind: "value", saleCents: 70000 });
  assert.deepEqual(planMove(vendeu, "vendeu", 50000), { kind: "none" });
});

test("periods and days follow the owner's calendar", () => {
  assert.equal(periodOf("7"), 7);
  assert.equal(periodOf("90"), 90);
  assert.equal(periodOf("365"), 30);
  assert.equal(periodOf(undefined), 30);
  assert.equal(timeZoneOf("Europe/Lisbon"), "Europe/Lisbon");
  assert.equal(timeZoneOf("Marte/Base"), "America/Sao_Paulo");
  // 01:30 UTC on the 26th is still the 25th in São Paulo (UTC-3).
  const now = Date.parse("2026-11-26T01:30:00Z");
  assert.equal(dayKey(now, "America/Sao_Paulo"), "2026-11-25");
  assert.equal(dayKey(now, "UTC"), "2026-11-26");
  assert.deepEqual(periodDays(now, 3, "America/Sao_Paulo"), ["2026-11-23", "2026-11-24", "2026-11-25"]);
  assert.equal(periodDays(Date.parse("2026-03-02T12:00:00Z"), 3, "UTC")[0], "2026-02-28", "month boundaries");
  // A daylight-saving change (Lisbon, 29 March 2026) skips no day and repeats none.
  const lisbon = periodDays(Date.parse("2026-04-01T12:00:00Z"), 7, "Europe/Lisbon");
  assert.deepEqual(lisbon, ["2026-03-26", "2026-03-27", "2026-03-28", "2026-03-29", "2026-03-30", "2026-03-31", "2026-04-01"]);
});

test("the dash adds up: stages sum to the leads, sales are Vendeu, the total is their values", () => {
  const now = Date.parse("2026-11-26T15:00:00Z"); // 12:00 in São Paulo
  const day = 86_400_000;
  const rows: DashLead[] = [
    { created_at: now - 1_000, origem: "meta_ads", stage: "vendeu", sale_cents: 150000 },
    { created_at: now - 2_000, origem: "meta_ads", stage: "novo", sale_cents: null },
    { created_at: now - day, origem: "instagram", stage: "vendeu", sale_cents: 50000 },
    { created_at: now - 3 * day, origem: "direto", stage: "perdido", sale_cents: null },
    { created_at: now - 6 * day, origem: "google_ads", stage: "em_conversa", sale_cents: null },
    // Outside 7 days, inside 30.
    { created_at: now - 10 * day, origem: "direto", stage: "vendeu", sale_cents: 30000 },
  ];
  const week = aggregateDash(rows, { now, days: 7, timeZone: "America/Sao_Paulo" });
  assert.equal(week.leads, 5);
  assert.equal(week.by_day.length, 7);
  assert.equal(week.to, "2026-11-26");
  assert.equal(week.from, "2026-11-20");
  assert.deepEqual(week.by_day.at(-1), { day: "2026-11-26", leads: 2 });
  assert.equal(week.by_day.reduce((sum, row) => sum + row.leads, 0), week.leads);
  assert.deepEqual(week.by_stage, { novo: 1, em_conversa: 1, vendeu: 2, perdido: 1 });
  assert.equal(Object.values(week.by_stage).reduce((sum, value) => sum + value, 0), week.leads);
  assert.equal(week.vendas, 2);
  assert.equal(week.vendido_cents, 200000);
  assert.equal(week.conversao, 2 / 5);
  assert.equal(week.ticket_cents, 100000);
  assert.deepEqual(week.by_origem.map((row) => [row.label, row.leads]), [["Anúncio Meta", 2], ["Google Ads", 1], ["Indicação/Direto", 1], ["Instagram", 1]]);

  const month = aggregateDash(rows, { now, days: 30, timeZone: "America/Sao_Paulo" });
  assert.equal(month.leads, 6);
  assert.equal(month.vendas, 3);
  assert.equal(month.vendido_cents, 230000);
  assert.equal(month.ticket_cents, Math.round(230000 / 3));

  const empty = aggregateDash([], { now, days: 7, timeZone: "America/Sao_Paulo" });
  assert.equal(empty.conversao, null);
  assert.equal(empty.ticket_cents, null);
  assert.deepEqual(empty.by_origem, []);
});
