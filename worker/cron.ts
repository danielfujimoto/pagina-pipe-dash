import type { Env } from "./env.ts";

/** Once a day: old login failures and rate-limit rows go away. Leads and their history stay. */
export async function runScheduled(now: number, env: Env) {
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM login_failures WHERE at < ?`).bind(now - 86_400_000),
    env.DB.prepare(`DELETE FROM lead_hits WHERE at < ?`).bind(now - 86_400_000),
  ]);
}
