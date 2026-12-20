const encoder = new TextEncoder();

/**
 * Constant-time string comparison. An unset expected value never matches, so a
 * missing secret fails closed instead of accepting an absent header.
 */
export function safeEqual(supplied: string | null | undefined, expected: string | null | undefined) {
  if (!supplied || !expected) return false;
  const a = encoder.encode(supplied);
  const b = encoder.encode(expected);
  if (a.byteLength !== b.byteLength) return false;
  let difference = 0;
  for (let index = 0; index < a.byteLength; index += 1) {
    difference |= a[index]! ^ b[index]!;
  }
  return difference === 0;
}

export function toHex(bytes: Uint8Array) {
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

export function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function base64ToBytes(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlToBytes(base64Url: string) {
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  return base64ToBytes(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
}

export function randomToken(byteLength = 24) {
  return bytesToBase64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export async function sha256Hex(text: string) {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text))));
}

export async function hmacSha256(secret: string, data: ArrayBuffer | Uint8Array | string) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const message = typeof data === "string" ? encoder.encode(data) : data;
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, message));
}

// Workers' WebCrypto refuses PBKDF2 above 100,000 iterations. New hashes use
// 30,000: about 2 ms of CPU, so login fits the Free plan's 10 ms per request.
// The login lockout (routes/auth.ts) is what stops guessing; the hash itself
// lives only in Worker Secrets. See docs/seguranca.md.
export const PBKDF2_MAX_ITERATIONS = 100_000;
export const PBKDF2_ITERATIONS = 30_000;
const PBKDF2_PREFIX = "pbkdf2_sha256";

async function pbkdf2(password: string, salt: string, iterations: number) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations },
    key,
    256,
  );
  return bytesToBase64Url(new Uint8Array(derived));
}

/** `pbkdf2_sha256$<iterations>$<salt>$<hash>`; scripts/secrets.mjs makes the same string with node:crypto. */
export async function hashPassword(password: string, salt = randomToken(16)) {
  return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${salt}$${await pbkdf2(password, salt, PBKDF2_ITERATIONS)}`;
}

export async function verifyPassword(password: string, stored: string | undefined) {
  const [prefix, rawIterations, salt, expected] = (stored ?? "").split("$");
  const iterations = Number(rawIterations);
  if (prefix !== PBKDF2_PREFIX || !salt || !expected) return false;
  if (!Number.isSafeInteger(iterations) || iterations < 10_000 || iterations > PBKDF2_MAX_ITERATIONS) return false;
  return safeEqual(await pbkdf2(password, salt, iterations), expected);
}
