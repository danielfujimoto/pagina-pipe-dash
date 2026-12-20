// npm run local: the whole system on this computer, with one command, no
// Cloudflare account and no secret to type.
//   1. installs the dependencies if they're missing;
//   2. creates .dev.vars with random local keys and a random local panel
//      password (only for this computer; never goes to GitHub or Cloudflare);
//   3. prepares the local database (D1 migrations --local, in .wrangler/);
//   4. starts the dev server and prints the page, the panel and the password.
//
// npm run senha-local: prints the local panel password again.
//
// Node built-ins only, no shell: the same on Mac and Windows.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fail, nodeIsRecent, packageBin, readEnvFile, ROOT, wrangler } from "./lib/common.mjs";
import { hashPassword } from "./secrets.mjs";

const DEV_VARS = path.join(ROOT, ".dev.vars");
const PASSWORD_LINE = /^#\s*Senha do painel local:\s*(\S+)\s*$/m;

function step(message) {
  console.log(`· ${message}`);
}

/** A password easy to read aloud and type: three groups of four, no 0/O or 1/l. */
export function localPassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const group = () => Array.from({ length: 4 }, () => alphabet[randomInt(alphabet.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

function readLocalPassword() {
  if (!existsSync(DEV_VARS)) return null;
  return PASSWORD_LINE.exec(readFileSync(DEV_VARS, "utf8"))?.[1] ?? null;
}

/** Writes .dev.vars once. If it already has both keys, it is kept as is (the password stays the same). */
function ensureDevVars() {
  const current = readEnvFile(DEV_VARS);
  if (current.JWT_SECRET && current.ADMIN_PASS_HASH) return false;
  const password = localPassword();
  writeFileSync(
    DEV_VARS,
    [
      "# Só para este computador (npm run local). Gerado sozinho: não vai para o GitHub nem para a Cloudflare.",
      "# A versão na internet tem outra senha, que você escolhe no segredos.env (npm run secrets).",
      `# Senha do painel local: ${password}`,
      `JWT_SECRET=${randomBytes(32).toString("base64url")}`,
      `ADMIN_PASS_HASH=${hashPassword(password)}`,
      "",
    ].join("\n"),
  );
  return true;
}

function dependenciesInstalled() {
  return ["wrangler", "vite", "hono", "react", "@cloudflare/vite-plugin"].every((name) => existsSync(path.join(ROOT, "node_modules", name, "package.json")));
}

function install() {
  step("Instalando as dependências (só na primeira vez; leva um ou dois minutos)…");
  // Inside `npm run`, npm_execpath is npm's own script: run it with this Node, no shell needed.
  const npmCli = process.env.npm_execpath;
  const result = npmCli && /\.c?js$/.test(npmCli)
    ? spawnSync(process.execPath, [npmCli, "install", "--no-audit", "--no-fund"], { cwd: ROOT, stdio: "inherit" })
    : spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["install", "--no-audit", "--no-fund"], { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) fail("A instalação falhou (veja acima). Confira a internet e rode de novo: npm run local");
}

// --- npm run senha-local ---
if (process.argv.includes("--senha")) {
  const password = readLocalPassword();
  if (!password) fail("Ainda não existe senha local. Rode: npm run local");
  console.log(`Senha do painel local (só deste computador): ${password}`);
  process.exit(0);
}

// --- npm run local ---
if (!nodeIsRecent()) fail(`Este sistema precisa do Node 22.18 ou mais novo (você tem ${process.versions.node}). Instale o Node LTS em nodejs.org e rode de novo.`);

if (!dependenciesInstalled()) install();

if (ensureDevVars()) step("Criei as chaves e a senha do painel deste computador (.dev.vars)");

step("Preparando o banco de dados local…");
const migrated = wrangler(["d1", "migrations", "apply", "DB", "--local"], { input: "y\n" });
if (migrated.status !== 0) fail(`Não consegui preparar o banco local:\n${(migrated.stderr || migrated.stdout).trim().slice(0, 2000)}`);

const vite = packageBin("vite");
if (!vite) fail("O Vite não está instalado. Rode: npm install");
step("Ligando o sistema…");

const password = readLocalPassword() ?? "(a que você definiu no .dev.vars)";
const child = spawn(process.execPath, [vite, "--port", "5173"], {
  cwd: ROOT,
  stdio: ["inherit", "pipe", "pipe"],
  env: { ...process.env, WRANGLER_SEND_METRICS: "false", FORCE_COLOR: "0", NO_COLOR: "1" },
});

let announced = false;
let buffer = "";
function watch(chunk, stream) {
  stream.write(chunk);
  if (announced) return;
  // eslint-disable-next-line no-control-regex
  buffer = (buffer + chunk.toString()).replace(/\u001b\[[0-9;]*m/g, "").slice(-4000);
  const url = /Local:\s+(http:\/\/[^\s/]+)\/?/.exec(buffer)?.[1];
  if (!url) return;
  announced = true;
  const line = "─".repeat(60);
  console.log(
    [
      "",
      line,
      "✓ Rodando no seu computador",
      "",
      `  Página de captura:  ${url}/`,
      `  Painel:             ${url}/painel  (pipe e dash)`,
      `  Senha do painel:    ${password}`,
      "",
      "  Essa senha é só deste computador. Os dados ficam aqui, na pasta .wrangler.",
      "  Para desligar: Ctrl+C. Para ligar de novo: npm run local",
      line,
      "",
    ].join("\n"),
  );
}
child.stdout.on("data", (chunk) => watch(chunk, process.stdout));
child.stderr.on("data", (chunk) => watch(chunk, process.stderr));

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => {
  if (!announced && code) console.error("✗ O sistema não ligou (veja acima).");
  process.exit(code ?? (signal ? 0 : 1));
});
