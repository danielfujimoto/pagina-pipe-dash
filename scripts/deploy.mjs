// The last step of `npm run deploy`: applies new migrations, publishes, and records the address in
// segredos.env (SITE_URL), where npm run doctor reads it.
import { fail, readWranglerConfig, wrangler, writeSegredos } from "./lib/common.mjs";

const config = readWranglerConfig();
process.env.CLOUDFLARE_ACCOUNT_ID = config.account_id;
// New migrations first (additive; applying again does nothing), so the code never runs on an older schema.
const migrated = wrangler(["d1", "migrations", "apply", "DB", "--remote"], { input: "y\n" });
if (migrated.status !== 0) fail(`As migrações do banco falharam, nada foi publicado:\n${migrated.stderr || migrated.stdout}`);
const result = wrangler(["deploy"], { inherit: true });
process.stdout.write(result.stdout);
if (result.status !== 0) {
  if (/workers\.dev subdomain/i.test(result.stdout + result.stderr)) {
    fail("Esta conta ainda não tem um endereço workers.dev. Abra dash.cloudflare.com → Workers & Pages uma vez, escolha o subdomínio, e rode de novo.");
  }
  fail("A publicação falhou (veja acima).");
}
const domain = config.routes?.[0]?.pattern;
const found = domain ? `https://${domain}` : /https:\/\/[a-z0-9.-]+\.workers\.dev/i.exec(result.stdout)?.[0];
if (found) {
  writeSegredos({ SITE_URL: found });
  console.log(`\n✓ No ar: ${found}\n  Página de captura: ${found}/\n  Obrigado: ${found}/obrigado\n  Painel: ${found}/painel`);
} else {
  console.log("\n· Publicado, mas não achei o endereço na saída. Copie o endereço https://… acima para SITE_URL no segredos.env.");
}
