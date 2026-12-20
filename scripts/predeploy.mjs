// Run by `npm run deploy` before anything else: logged in, the account this
// folder belongs to, provisioned, the login secrets published. It changes nothing.
import { fail, isProvisioned, publishedSecrets, readWranglerConfig, requireLogin } from "./lib/common.mjs";

let config;
try {
  config = readWranglerConfig();
} catch {
  fail("wrangler.jsonc ilegível. Rode de novo: npm run provision");
}
if (!isProvisioned(config)) fail("O banco ainda não foi criado na sua Cloudflare. Rode antes: npm run provision");
const who = requireLogin();
const account = who.accounts.find((item) => item.id === config.account_id);
if (!account) fail(`Esta pasta é da conta ${config.account_id}, que não está no seu login da Cloudflare (${who.email ?? "sem e-mail"}).`);
process.env.CLOUDFLARE_ACCOUNT_ID = config.account_id;
const secrets = publishedSecrets();
const missing = ["ADMIN_PASS_HASH", "JWT_SECRET"].filter((name) => !secrets.has(name));
if (missing.length > 0) fail("A senha do painel ainda não foi publicada. Escreva PAINEL_SENHA no segredos.env e rode: npm run secrets");
console.log(`✓ Publicando o Worker ${config.name} na conta "${account.name}"`);
