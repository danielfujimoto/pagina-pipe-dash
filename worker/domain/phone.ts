/**
 * Phones are kept as digits with the country code ("5511987654321").
 *
 * Brazilian mobiles exist in two forms on WhatsApp: with the 9 after the area
 * code, and without it (accounts older than the ninth digit). `phoneKey` maps
 * both to the same key, so the same person typed twice is one card.
 */
export function digits(value: unknown) {
  return String(value ?? "").replace(/\D/g, "");
}

/** The phone typed in a form, in canonical form, or null if it can't be a phone. */
export function canonicalPhone(input: unknown): string | null {
  const raw = String(input ?? "").trim();
  let number = digits(raw);
  if (!number) return null;
  const international = raw.startsWith("+") || raw.startsWith("00");
  if (raw.startsWith("00")) number = number.replace(/^00/, "");
  if (!international) {
    number = number.replace(/^0+/, "");
    // Area code + number, typed the Brazilian way. Without a +, anything else must already be a Brazilian number.
    if (number.length === 10 || number.length === 11) number = `55${number}`;
    else if (!/^55\d{10,11}$/.test(number)) return null;
  }
  if (number.startsWith("55")) return /^55[1-9]{2}(9\d{8}|[2-8]\d{7}|\d{8})$/.test(number) ? number : null;
  return number.length >= 8 && number.length <= 15 ? number : null;
}

/** Matching key: Brazilian numbers without the optional 9, everything else as is. */
export function phoneKey(phone: string | null | undefined): string | null {
  const number = digits(phone);
  if (!number) return null;
  const match = /^55([1-9]{2})9?(\d{8})$/.exec(number);
  return match ? `55${match[1]}${match[2]}` : number;
}
