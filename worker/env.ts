export interface Env {
  DB: D1Database;

  // Secrets. Online: published by scripts/secrets.mjs through `wrangler secret bulk`.
  // On your computer: .dev.vars, written by scripts/local.mjs with random local values.
  /** Signs the panel's session cookie. */
  JWT_SECRET?: string;
  /** `pbkdf2_sha256$<iterations>$<salt>$<hash>` of the panel password. */
  ADMIN_PASS_HASH?: string;
}

export type AppEnv = { Bindings: Env };

const REQUIRED_SECRETS = ["JWT_SECRET", "ADMIN_PASS_HASH"] as const;

export function missingSecrets(env: Env) {
  return REQUIRED_SECRETS.filter((name) => !env[name]);
}
