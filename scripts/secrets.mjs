// npm run secrets                  publishes the panel password from segredos.env to the Worker
//                                   (a new password also replaces JWT_SECRET: every open session ends)
// npm run secrets -- --rotate      also replaces JWT_SECRET (logs everyone out of the panel)
// node scripts/secrets.mjs --hash-password <senha>   a hash for a .dev.vars by hand
//
// Without ever printing a value:
// - turns PAINEL_SENHA into ADMIN_PASS_HASH (the password itself never leaves this computer);
// - generates JWT_SECRET (kept only in the Worker);
// - sends them to `wrangler secret bulk` through stdin, never a file. If the Worker
//   doesn't exist yet, wrangler creates an empty one to hold them; npm run deploy
//   publishes the code over it, and the secrets stay;
// - then blanks PAINEL_SENHA in segredos.env: from then on it lives only in Cloudflare,
//   as a hash. A new password: type it again and rerun.
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { pathToFileURL } from "node:url";
import { fail, isProvisioned, publishedSecrets, readSegredos, readWranglerConfig, requireLogin, wrangler, writeSegredos } from "./lib/common.mjs";

// Must match worker/lib/crypto.ts (PBKDF2_ITERATIONS).
export const ITERATIONS = 30_000;
const REQUIRED = ["JWT_SECRET", "ADMIN_PASS_HASH"];

const token = (bytes = 32) => randomBytes(bytes).toString("base64url");

export function hashPassword(password, salt = token(16), iterations = ITERATIONS) {
  const hash = pbkdf2Sync(password, salt, iterations, 32, "sha256").toString("base64url");
  return `pbkdf2_sha256$${iterations}$${salt}$${hash}`;
}

/** Checks segredos.env; returns the secrets to publish and the keys to blank afterwards. */
export function plan(values, published, { rotate = false, generate = token } = {}) {
  const problems = [];
  const secrets = {};
  const blank = [];

  const password = values.PAINEL_SENHA ?? "";
  if (password) {
    if (password.length < 12) problems.push("PAINEL_SENHA precisa de pelo menos 12 caracteres");
    else if (password.length > 200) problems.push("PAINEL_SENHA de até 200 caracteres");
    else {
      secrets.ADMIN_PASS_HASH = hashPassword(password);
      blank.push("PAINEL_SENHA");
    }
  }
  // A new password ends every open session too: a leaked password or a stolen session stops working.
  if (rotate || !published.has("JWT_SECRET") || secrets.ADMIN_PASS_HASH) secrets.JWT_SECRET = generate();

  const missing = REQUIRED.filter((name) => !secrets[name] && !published.has(name)).map((name) => (name === "ADMIN_PASS_HASH" ? "PAINEL_SENHA" : name));
  return { problems, missing, secrets, blank };
}

const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const args = process.argv.slice(2);
  if (args[0] === "--hash-password") {
    if (!args[1] || args[1].length < 12) fail("Senha de pelo menos 12 caracteres.");
    console.log(hashPassword(args[1]));
    process.exit(0);
  }

  requireLogin();
  const config = readWranglerConfig();
  if (!isProvisioned(config)) fail("Rode antes: npm run provision");
  process.env.CLOUDFLARE_ACCOUNT_ID = config.account_id;

  const published = publishedSecrets();
  const { problems, missing, secrets, blank } = plan(readSegredos(), published, { rotate: args.includes("--rotate") });
  if (problems.length > 0) fail(`Confira o segredos.env:\n  - ${problems.join("\n  - ")}`);
  if (missing.length > 0) fail(`Faltam no segredos.env: ${missing.join(", ")}. Preencha no editor, salve e rode de novo.`);

  const names = Object.keys(secrets);
  if (names.length === 0) {
    console.log("✓ Nada novo para publicar.");
    process.exit(0);
  }
  const result = wrangler(["secret", "bulk"], { input: JSON.stringify(secrets) });
  if (result.status !== 0) fail(`A publicação falhou (nada foi apagado do segredos.env):\n${(result.stderr || result.stdout).slice(0, 2000)}`);

  if (blank.length > 0) writeSegredos(Object.fromEntries(blank.map((key) => [key, ""])));
  console.log(`✓ Publicados no Worker ${config.name}: ${names.join(", ")}`);
  if (blank.length > 0) console.log("✓ A senha foi apagada do segredos.env (agora só na Cloudflare, guardada como hash)");
  if (published.size === 0) console.log("· Próximo: npm run deploy");
}
