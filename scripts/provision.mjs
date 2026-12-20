// npm run provision
//   --account <id>     when your Cloudflare login has more than one account
//   --name <nome>      the Worker's name (default pagina-pipe-dash; it goes in the address)
//   --domain pagina.seudominio.com.br   optional, a domain already on this Cloudflare account
//
// Creates (or finds, when run again) the database in your Cloudflare account,
// writes wrangler.jsonc and applies the database migrations. Safe to run more
// than once. It never deploys and never touches secrets.
import { existsSync, writeFileSync } from "node:fs";
import { ensureSegredos, fail, parseJsonOutput, readWranglerConfig, renderWranglerConfig, requireLogin, WRANGLER_CONFIG, wrangler } from "./lib/common.mjs";

const args = process.argv.slice(2);
const option = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

let previous = null;
try {
  previous = existsSync(WRANGLER_CONFIG) ? readWranglerConfig() : null;
} catch {
  previous = null;
}

const name = option("--name") ?? previous?.name ?? "pagina-pipe-dash";
if (!/^[a-z0-9]([a-z0-9-]{0,52}[a-z0-9])?$/.test(name)) fail("Nome inválido: letras minúsculas, números e hífens.");

const previousDomain = previous?.routes?.[0]?.pattern ?? null;
const domain = (option("--domain") ?? previousDomain)?.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "") || null;
if (domain && !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.){2,}[a-z]{2,}$/.test(domain)) fail(`"${domain}" não parece um subdomínio (ex.: pagina.suaempresa.com.br).`);

// --- The account ---
const who = requireLogin();
const wanted = option("--account") ?? previous?.account_id;
let account = wanted ? who.accounts.find((item) => item.id === wanted) : null;
if (wanted && !account) fail(`A conta ${wanted} não está no seu login da Cloudflare (${who.email ?? "sem e-mail"}).`);
if (!account) {
  if (who.accounts.length === 0) fail("Seu login da Cloudflare não tem nenhuma conta. Crie uma em dash.cloudflare.com e rode de novo.");
  if (who.accounts.length > 1) {
    fail(
      `Seu login tem ${who.accounts.length} contas. Escolha uma e rode de novo com --account:\n` +
        who.accounts.map((item) => `  ${item.id}  ${item.name}`).join("\n"),
    );
  }
  account = who.accounts[0];
}
process.env.CLOUDFLARE_ACCOUNT_ID = account.id;
console.log(`✓ Cloudflare: conta "${account.name}" (${account.id})`);

// --- The database (D1) ---
function findDatabase() {
  const list = wrangler(["d1", "list", "--json"]);
  if (list.status !== 0) fail(`Não consegui listar os bancos D1:\n${list.stderr || list.stdout}`);
  return (parseJsonOutput(list.stdout) ?? []).find((database) => database.name === name) ?? null;
}
let database = findDatabase();
if (database) console.log(`✓ Banco ${name} já existe`);
else {
  const created = wrangler(["d1", "create", name]);
  if (created.status !== 0) fail(`Não consegui criar o banco:\n${created.stderr || created.stdout}`);
  database = findDatabase();
  if (!database) fail("O banco foi criado, mas ainda não aparece na lista. Rode de novo em um minuto.");
  console.log(`✓ Banco ${name} criado`);
}

writeFileSync(WRANGLER_CONFIG, renderWranglerConfig({ name, accountId: account.id, d1Id: database.uuid, domain }));
console.log(`✓ wrangler.jsonc escrito (Worker ${name}${domain ? `, endereço ${domain}` : ""})`);

// --- Migrations (additive; applying again does nothing) ---
const migrated = wrangler(["d1", "migrations", "apply", "DB", "--remote"], { input: "y\n" });
if (migrated.status !== 0) fail(`As migrações falharam:\n${migrated.stderr || migrated.stdout}`);
console.log("✓ Banco pronto");

if (ensureSegredos()) console.log("✓ Criei o segredos.env: escreva nele a senha do painel (PAINEL_SENHA), no editor");
console.log("\nPróximo: a senha do painel no segredos.env, depois npm run secrets e npm run deploy.");
