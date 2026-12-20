// Shared by the scripts in scripts/. Node built-ins only, so they run on Mac and
// Windows before anything else is installed. Messages are in pt-BR; nothing here
// ever prints a secret's value.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const SEGREDOS = path.join(ROOT, "segredos.env");
const SEGREDOS_EXEMPLO = path.join(ROOT, "segredos.exemplo.env");
export const WRANGLER_CONFIG = path.join(ROOT, "wrangler.jsonc");
export const USER_AGENT = "pagina-pipe-dash-cli";
export const PUBLIC_REPO = /gustavokrob\/pagina-pipe-dash/i;

export function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

export function nodeIsRecent() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  return major > 22 || (major === 22 && minor >= 18);
}

// --- segredos.env: KEY=VALUE lines; comments and order are kept on write ---

export function ensureSegredos() {
  if (existsSync(SEGREDOS)) return false;
  writeFileSync(SEGREDOS, readFileSync(SEGREDOS_EXEMPLO, "utf8"));
  return true;
}

export function readEnvFile(file) {
  if (!existsSync(file)) return {};
  const values = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    values[match[1]] = value;
  }
  return values;
}

export function readSegredos() {
  return readEnvFile(SEGREDOS);
}

/** Sets (or blanks, with "") the given keys, keeping every other line as it is. */
export function writeSegredos(updates) {
  ensureSegredos();
  const pending = new Map(Object.entries(updates));
  const lines = readFileSync(SEGREDOS, "utf8").split(/\r?\n/).map((line) => {
    const match = /^\s*([A-Z0-9_]+)\s*=/.exec(line);
    if (!match || !pending.has(match[1])) return line;
    const value = pending.get(match[1]);
    pending.delete(match[1]);
    return `${match[1]}=${value}`;
  });
  for (const [key, value] of pending) lines.push(`${key}=${value}`);
  writeFileSync(SEGREDOS, lines.join("\n"));
}

// --- Tools from node_modules, run with this same Node and an argument array (no shell) ---

/** The path of a package's bin script, found next to its package.json (some "exports" hide bin/). */
export function packageBin(name, binName = name) {
  try {
    const manifest = createRequire(path.join(ROOT, "package.json")).resolve(`${name}/package.json`);
    const { bin } = JSON.parse(readFileSync(manifest, "utf8"));
    return path.join(path.dirname(manifest), typeof bin === "string" ? bin : bin[binName]);
  } catch {
    return null;
  }
}

export function wrangler(args, { input, inherit = false } = {}) {
  const bin = packageBin("wrangler");
  if (!bin) fail("O wrangler não está instalado. Rode: npm install");
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: ROOT,
    input,
    encoding: "utf8",
    stdio: inherit ? ["inherit", "pipe", "inherit"] : undefined,
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    maxBuffer: 16 * 1024 * 1024,
  });
  return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

/** The first JSON value in wrangler's output (it may print a banner before it). */
export function parseJsonOutput(text) {
  const start = text.search(/[[{]/);
  if (start < 0) return null;
  try {
    return JSON.parse(text.slice(start));
  } catch {
    return null;
  }
}

// --- Cloudflare login: `npx wrangler login` (the browser asks to allow) ---

/** Who is logged in, and their accounts; null when nobody is. */
export function whoami() {
  const result = wrangler(["whoami", "--json"]);
  if (result.status !== 0) return null;
  const body = parseJsonOutput(result.stdout);
  if (!body || body.loggedIn === false) return null;
  const accounts = (Array.isArray(body.accounts) ? body.accounts : [])
    .map((account) => ({ id: String(account.id ?? ""), name: String(account.name ?? "") }))
    .filter((account) => /^[0-9a-f]{32}$/.test(account.id));
  return { email: body.email ?? null, accounts };
}

export function requireLogin() {
  const who = whoami();
  if (!who) fail("Você ainda não entrou na Cloudflare neste computador. Rode: npx wrangler login (abre o navegador; clique em Allow).");
  return who;
}

// --- wrangler.jsonc: written whole by provision.mjs, read back by the others ---

export function readWranglerConfig() {
  const text = readFileSync(WRANGLER_CONFIG, "utf8");
  // Drop // comments on their own line or after a value; URLs keep theirs (the lookbehind).
  const stripped = text.replace(/^\s*\/\/.*$/gm, "").replace(/(?<!:)\/\/.*$/gm, "");
  return JSON.parse(stripped);
}

export function isProvisioned(config) {
  const d1 = config.d1_databases?.[0]?.database_id ?? "";
  return /^[0-9a-f]{32}$/.test(config.account_id ?? "") && /^[0-9a-f-]{36}$/.test(d1) && !/^0{8}-/.test(d1);
}

export function renderWranglerConfig({ name, accountId, d1Id, domain = null }) {
  const entry = domain
    ? `  // Your own subdomain. workers.dev stays off, so there is one address only.
  "workers_dev": false,
  "preview_urls": false,
  "routes": [{ "pattern": ${JSON.stringify(domain)}, "custom_domain": true }],`
    : `  // The free *.workers.dev address. A domain of your own: docs/dominio.md.
  "workers_dev": true,
  "preview_urls": false,`;
  return `{
  "$schema": "./node_modules/wrangler/config-schema.json",
  // Written by scripts/provision.mjs. Run it again rather than editing by hand.
  "name": ${JSON.stringify(name)},
  "account_id": ${JSON.stringify(accountId)},
  "main": "./worker/index.ts",
  "compatibility_date": "2026-10-20",
${entry}
  // The pages (index.html, obrigado.html, painel.html) are static assets; the
  // Worker answers the form, the login and the panel's API.
  "assets": {
    "html_handling": "auto-trailing-slash",
    "not_found_handling": "none",
    "run_worker_first": ["/api/*", "/auth/*"]
  },
  // Once a day: clears old login failures and rate-limit rows.
  "triggers": { "crons": ["17 7 * * *"] },
  "observability": { "enabled": true, "head_sampling_rate": 1 },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": ${JSON.stringify(name)},
      "database_id": ${JSON.stringify(d1Id)},
      "migrations_dir": "db/migrations"
    }
  ]
}
`;
}

/** The Worker's published secret names, or an empty set when the Worker doesn't exist yet. */
export function publishedSecrets() {
  const listed = wrangler(["secret", "list", "--format", "json"]);
  if (listed.status === 0) return new Set((parseJsonOutput(listed.stdout) ?? []).map((secret) => secret.name));
  const output = `${listed.stdout}\n${listed.stderr}`;
  if (/10007|not found|does not exist|doesn't exist/i.test(output)) return new Set();
  fail(`Não consegui ler os segredos do Worker:\n${output.trim().slice(0, 2000)}`);
}
