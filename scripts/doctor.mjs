// npm run doctor                 what's ready to run on this computer, and what's still
//                                missing to go online (as information)
// npm run doctor -- --publicar   the same, with everything for going online required
//
// It changes nothing and never prints a secret's value.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { isProvisioned, nodeIsRecent, PUBLIC_REPO, readEnvFile, readSegredos, readWranglerConfig, ROOT, USER_AGENT, whoami } from "./lib/common.mjs";

const strict = process.argv.includes("--publicar");
let blocking = 0;
const ok = (message) => console.log(`✓ ${message}`);
const bad = (message, hint) => {
  blocking += 1;
  console.log(`✗ ${message}${hint ? `\n    → ${hint}` : ""}`);
};
const later = (message, hint) => (strict ? bad(message, hint) : console.log(`· ${message}${hint ? `  (${hint})` : ""}`));
const info = (message) => console.log(`· ${message}`);
const run = (command, args) => spawnSync(command, args, { encoding: "utf8", shell: process.platform === "win32" });

// --- This computer: what `npm run local` needs ---
console.log("Neste computador");
if (nodeIsRecent()) ok(`Node ${process.versions.node}`);
else bad(`Node ${process.versions.node} (precisa de 22.18 ou mais novo)`, "Instale o Node LTS em nodejs.org");
if (existsSync(path.join(ROOT, "node_modules", "wrangler")) && existsSync(path.join(ROOT, "node_modules", "vite"))) ok("Dependências instaladas");
else info("Dependências ainda não instaladas (o npm run local instala)");
if (!existsSync(path.join(ROOT, ".claude")) || !existsSync(path.join(ROOT, ".gitignore"))) bad("Faltam arquivos ocultos (.claude, .gitignore)", "Baixe a pasta de novo pelo git clone");
const devVars = readEnvFile(path.join(ROOT, ".dev.vars"));
if (devVars.JWT_SECRET && devVars.ADMIN_PASS_HASH) ok("Senha do painel local criada (npm run senha-local mostra)");
else info("Senha do painel local ainda não criada (o npm run local cria)");
const page = readFileSync(path.join(ROOT, "index.html"), "utf8");
if (/Sua Empresa|Uma frase clara sobre/.test(page)) info("A página ainda tem os textos de exemplo (peça: personalize a minha página)");
else ok("Página personalizada");

// --- Going online ---
console.log("\nPara publicar na internet");
const git = run("git", ["--version"]);
if (git.status === 0) ok(git.stdout.trim());
else later("Git não instalado", "docs/github.md");
const gh = run("gh", ["auth", "status"]);
if (gh.error || gh.status === null) later("GitHub CLI (gh) não instalado", "docs/github.md");
else if (gh.status !== 0) later("GitHub: você ainda não entrou", "gh auth login  (docs/github.md)");
else ok("GitHub: conectado");
const remotes = run("git", ["-C", ROOT, "remote", "-v"]);
if (remotes.status === 0) {
  const origin = /^origin\s+(\S+)/m.exec(remotes.stdout)?.[1];
  if (!origin) later("Sem cópia privada no seu GitHub ainda (origin)", "docs/github.md");
  else if (PUBLIC_REPO.test(origin)) later("O origin ainda é o repositório público da KROB", "crie a sua cópia privada: docs/github.md");
  else ok(`Sua cópia no GitHub: ${origin.replace(/\/\/[^@/]+@/, "//")}`);
}

const who = whoami();
if (who) ok(`Cloudflare: conectado${who.email ? ` (${who.email})` : ""}, ${who.accounts.length} conta(s)`);
else later("Cloudflare: você ainda não entrou", "npx wrangler login");
let config = null;
try {
  config = readWranglerConfig();
} catch {
  bad("wrangler.jsonc ilegível", "npm run provision o escreve de novo");
}
if (config) {
  if (isProvisioned(config)) ok(`Banco criado na Cloudflare (Worker ${config.name})`);
  else later("Banco ainda não criado na Cloudflare", "npm run provision");
}

// --- segredos.env (names only) ---
const values = readSegredos();
const filled = (key) => Boolean(values[key]?.trim());
if (!existsSync(path.join(ROOT, "segredos.env"))) later("segredos.env ainda não existe", "o npm run provision cria");
else if (filled("PAINEL_SENHA")) info("segredos.env: PAINEL_SENHA preenchida, falta publicar (npm run secrets)");
else if (!filled("SITE_URL")) later("segredos.env: falta a senha do painel (PAINEL_SENHA)", "preencha no editor e rode npm run secrets");

// --- Online ---
const base = values.SITE_URL;
if (!base) later("Ainda não publicado", "npm run deploy");
else {
  const health = await fetch(new URL("/api/public/health", base), { headers: { "user-agent": USER_AGENT } })
    .then((response) => response.status)
    .catch(() => 0);
  if (health === 200) ok(`No ar: ${base}  (painel: ${base}/painel)`);
  else bad(`${base} não respondeu como esperado (${health || "sem resposta"})`, "npm run deploy");
}

console.log(blocking === 0 ? "\nTudo certo." : `\n${blocking} item(ns) para resolver.`);
process.exit(blocking === 0 ? 0 : 1);
