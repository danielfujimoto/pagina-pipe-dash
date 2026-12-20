import assert from "node:assert/strict";
import { test } from "node:test";
import type { Dash } from "../worker/domain/dash.ts";
import { exec, rows } from "./helpers/d1.ts";
import { ORIGIN, PASSWORD, setup } from "./helpers/app.ts";

type PipeBody = { leads: Array<{ id: string; name: string; stage: string; origem: string; sale_cents: number | null; submissions: number }> };

test("the class: three leads → pipe → one to Vendeu → the dash counts it", async () => {
  const { request, lead, sqlite } = await setup();

  assert.equal((await lead({ nome: "Ana Teste", whatsapp: "(11) 98765-4321", procura: "Quero um orçamento", utm_source: "facebook", utm_medium: "cpc", utm_campaign: "black" })).status, 200);
  assert.equal((await lead({ nome: "Bruno Exemplo", whatsapp: "21 99999-1111", referrer: "https://www.google.com/" })).status, 200);
  assert.equal((await lead({ nome: "Carla Fictícia", whatsapp: "31988887777", procura: "Preço do plano" })).status, 200);

  // The pipe: three cards in Novo, each with its origin.
  const pipe = (await (await request("/api/pipe", { as: "human" })).json()) as PipeBody;
  assert.equal(pipe.leads.length, 3);
  assert.ok(pipe.leads.every((card) => card.stage === "novo"));
  const byName = Object.fromEntries(pipe.leads.map((card) => [card.name, card]));
  assert.equal(byName["Ana Teste"]!.origem, "meta_ads");
  assert.equal(byName["Bruno Exemplo"]!.origem, "google_organico");
  assert.equal(byName["Carla Fictícia"]!.origem, "direto");

  const ana = byName["Ana Teste"]!.id;
  const bruno = byName["Bruno Exemplo"]!.id;
  // Drag to Em conversa, then to Vendeu: first without the value (refused), then with it.
  assert.equal((await request(`/api/leads/${ana}`, { method: "PATCH", json: { stage: "em_conversa" }, as: "human" })).status, 200);
  const noValue = await request(`/api/leads/${ana}`, { method: "PATCH", json: { stage: "vendeu" }, as: "human" });
  assert.equal(noValue.status, 400);
  assert.equal(((await noValue.json()) as { error: string }).error, "Diga o valor da venda.");
  assert.equal((await request(`/api/leads/${ana}`, { method: "PATCH", json: { stage: "vendeu", sale_cents: 150000 }, as: "human" })).status, 200);
  assert.equal((await request(`/api/leads/${bruno}`, { method: "PATCH", json: { stage: "perdido" }, as: "human" })).status, 200);

  const dash = (await (await request("/api/dash?days=7&tz=America/Sao_Paulo", { as: "human" })).json()) as Dash;
  assert.equal(dash.leads, 3);
  assert.equal(dash.vendas, 1);
  assert.equal(dash.vendido_cents, 150000);
  assert.equal(dash.ticket_cents, 150000);
  assert.ok(Math.abs(dash.conversao! - 1 / 3) < 1e-9);
  assert.deepEqual(dash.by_stage, { novo: 1, em_conversa: 0, vendeu: 1, perdido: 1 });
  assert.equal(dash.by_day.at(-1)!.leads, 3);
  assert.deepEqual(
    dash.by_origem.map((row) => row.origem).sort(),
    ["direto", "google_organico", "meta_ads"],
  );

  // The card: UTMs and the history of every move.
  const detail = (await (await request(`/api/leads/${ana}`, { as: "human" })).json()) as {
    lead: Record<string, unknown>;
    history: Array<{ kind: string; from_stage: string | null; to_stage: string | null; sale_cents: number | null }>;
  };
  assert.equal(detail.lead.utm_campaign, "black");
  assert.equal(detail.lead.phone_key, undefined, "internal key stays inside");
  assert.deepEqual(
    detail.history.map((row) => [row.kind, row.from_stage, row.to_stage, row.sale_cents]).reverse(),
    [
      ["entrou", null, "novo", null],
      ["etapa", "novo", "em_conversa", null],
      ["etapa", "em_conversa", "vendeu", 150000],
    ],
  );

  // Leaving Vendeu takes the sale out of the dash.
  await request(`/api/leads/${ana}`, { method: "PATCH", json: { stage: "em_conversa" }, as: "human" });
  assert.equal(rows(sqlite, "SELECT sale_cents FROM leads WHERE id = ?", ana)[0]!.sale_cents, null);
  const after = (await (await request("/api/dash?days=7", { as: "human" })).json()) as Dash;
  assert.equal(after.vendas, 0);
  assert.equal(after.vendido_cents, 0);
});

test("the same WhatsApp keeps the existing card and history", async () => {
  const { lead, sqlite } = await setup();
  await lead({ nome: "Dani Teste", whatsapp: "(41) 99876-5432", utm_source: "instagram" });
  exec(sqlite, "UPDATE leads SET stage = 'perdido'");
  // The old 8-digit form of the same mobile, from another link.
  assert.equal((await lead({ nome: "Daniela Teste", whatsapp: "41 9876-5432", procura: "Voltei" })).status, 200);
  const [card] = rows(sqlite, "SELECT id, name, procura, submissions, origem, stage FROM leads");
  assert.equal(rows(sqlite, "SELECT COUNT(*) AS n FROM leads")[0]!.n, 1);
  assert.equal(card!.name, "Dani Teste");
  assert.equal(card!.procura, null);
  assert.equal(card!.submissions, 1);
  assert.equal(card!.origem, "instagram", "the first origin is kept");
  assert.equal(card!.stage, "perdido");
  assert.deepEqual(rows(sqlite, "SELECT kind FROM lead_history"), [{ kind: "entrou" }]);
});

test("the form refuses robots, bad data and floods", async () => {
  const { lead, sqlite } = await setup();
  const robot = await lead({ nome: "Robô", whatsapp: "11987654321", empresa_site: "http://spam.example" });
  assert.equal(robot.status, 200, "robots get a normal answer");
  assert.equal(rows(sqlite, "SELECT COUNT(*) AS n FROM leads")[0]!.n, 0);

  assert.equal((await lead({ nome: "Ana Teste", whatsapp: "123" })).status, 400);
  assert.equal((await lead({ nome: "", whatsapp: "11987654321" })).status, 400);

  for (let index = 0; index < 10; index += 1) {
    assert.equal((await lead({ nome: `Pessoa ${index}`, whatsapp: `1198765${String(index).padStart(4, "0")}` }, "198.51.100.7")).status, 200);
  }
  assert.equal((await lead({ nome: "Pessoa 11", whatsapp: "11987659999" }, "198.51.100.7")).status, 429);
  assert.equal((await lead({ nome: "Outra Pessoa", whatsapp: "11987658888" }, "198.51.100.8")).status, 200, "another connection is fine");
});

test("a write from another site is refused, even with the session", async () => {
  const { request, lead, sqlite } = await setup();
  assert.equal((await request("/api/public/lead", { json: { nome: "Ana Teste", whatsapp: "11987654321" }, origin: "https://outro-site.example" })).status, 403);
  await lead({ nome: "Ana Teste", whatsapp: "11987654321" });
  const [card] = rows<{ id: string }>(sqlite, "SELECT id FROM leads");
  const response = await request(`/api/leads/${card!.id}`, { method: "DELETE", as: "human", origin: "https://outro-site.example" });
  assert.equal(response.status, 403);
  assert.equal(rows(sqlite, "SELECT COUNT(*) AS n FROM leads")[0]!.n, 1);
});

test("the panel needs the login; 10 wrong passwords lock it for 15 minutes", async () => {
  const { request, lead, sqlite } = await setup();
  for (const path of ["/api/pipe", "/api/dash", "/api/changes", "/api/leads/x"]) assert.equal((await request(path)).status, 401, path);
  assert.equal((await request("/api/pipe", { headers: { cookie: "__Host-ppd_session=forjado.e.invalido" } })).status, 401);
  assert.deepEqual(await (await request("/auth/me")).json(), { authed: false });
  assert.deepEqual(await (await request("/auth/me", { as: "human" })).json(), { authed: true });

  const login = await request("/auth/login", { json: { password: PASSWORD } });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie") ?? "";
  assert.match(cookie, /^__Host-ppd_session=/);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  assert.match(cookie, /SameSite=Strict/);
  assert.equal(login.headers.get("cache-control"), "no-store");

  // The version the panel polls moves with every change, and a card can be deleted.
  await lead({ nome: "Teste Apagar", whatsapp: "11987654321" });
  const before = ((await (await request("/api/changes", { as: "human" })).json()) as { v: number }).v;
  const [card] = rows<{ id: string }>(sqlite, "SELECT id FROM leads");
  assert.equal((await request(`/api/leads/${card!.id}`, { method: "DELETE", as: "human" })).status, 200);
  const after = ((await (await request("/api/changes", { as: "human" })).json()) as { v: number }).v;
  assert.ok(after > before);
  assert.equal(rows(sqlite, "SELECT COUNT(*) AS n FROM lead_history")[0]!.n, 0);

  for (let attempt = 0; attempt < 10; attempt += 1) {
    assert.equal((await request("/auth/login", { json: { password: "errada-errada" } })).status, 401);
  }
  assert.equal((await request("/auth/login", { json: { password: PASSWORD } })).status, 429, "even the right one waits");
  const elsewhere = await request("/auth/login", { json: { password: PASSWORD }, headers: { "cf-connecting-ip": "203.0.113.9" } });
  assert.equal(elsewhere.status, 200, "someone guessing from one connection doesn't lock the owner out");
});

test("a right password leaves no failure behind; parallel guesses still stop at the limit", async () => {
  const { request, sqlite } = await setup();
  assert.equal((await request("/auth/login", { json: { password: PASSWORD } })).status, 200);
  assert.equal(rows(sqlite, "SELECT COUNT(*) AS n FROM login_failures")[0]!.n, 0);
  const burst = await Promise.all(Array.from({ length: 15 }, () => request("/auth/login", { json: { password: "errada-errada" } })));
  assert.equal(burst.filter((response) => response.status === 401).length, 10);
  assert.equal(burst.filter((response) => response.status === 429).length, 5);
  assert.equal(rows(sqlite, "SELECT COUNT(*) AS n FROM login_failures")[0]!.n, 10);
});

test("on this computer (http://localhost) the session cookie works without Secure; elsewhere never", async () => {
  const { request } = await setup();
  const local = await request("/auth/login", { json: { password: PASSWORD }, base: "http://localhost:5173" });
  const cookie = local.headers.get("set-cookie") ?? "";
  assert.match(cookie, /^ppd_session_local=/);
  assert.doesNotMatch(cookie, /Secure/);
  assert.equal((await request("/api/pipe", { as: "human", base: "http://localhost:5173" })).status, 200);

  const plainHttp = await request("/auth/login", { json: { password: PASSWORD }, base: "http://pagina.exemplo.com.br" });
  assert.match(plainHttp.headers.get("set-cookie") ?? "", /^__Host-ppd_session=.*Secure/);
  assert.equal(ORIGIN.startsWith("https://"), true);
});

test("panel edits: notes, name, the sale value, and what is refused", async () => {
  const { request, lead, sqlite } = await setup();
  await lead({ nome: "Eva Teste", whatsapp: "11987654321" });
  const [card] = rows<{ id: string }>(sqlite, "SELECT id FROM leads");
  const patch = (json: unknown) => request(`/api/leads/${card!.id}`, { method: "PATCH", json, as: "human" });

  assert.equal((await patch({ notes: "Ligar na segunda" })).status, 200);
  assert.equal((await patch({ name: "Eva Teste Silva" })).status, 200);
  assert.equal((await patch({ sale_cents: 1000 })).status, 400, "a value only for Vendeu");
  assert.equal((await patch({ stage: "vendeu", sale_cents: -5 })).status, 400);
  assert.equal((await patch({ stage: "vendeu", sale_cents: 99000 })).status, 200);
  assert.equal((await patch({ sale_cents: 120000 })).status, 200, "changing the value of a sale");
  assert.equal((await patch({ notes: "x".repeat(5001) })).status, 400);
  assert.equal((await request(`/api/leads/${card!.id}`, { method: "PATCH", body: "não é json", headers: { "content-type": "application/json" }, as: "human" })).status, 400);
  assert.deepEqual(rows(sqlite, "SELECT name, notes, stage, sale_cents FROM leads"), [
    { name: "Eva Teste Silva", notes: "Ligar na segunda", stage: "vendeu", sale_cents: 120000 },
  ]);
  assert.deepEqual(
    rows(sqlite, "SELECT kind, sale_cents FROM lead_history ORDER BY id").map((row) => [row.kind, row.sale_cents]),
    [["entrou", null], ["etapa", 99000], ["valor", 120000]],
  );
  assert.throws(() => exec(sqlite, "UPDATE leads SET stage = 'novo'"), /CHECK/, "the schema refuses a value outside Vendeu too");
});
