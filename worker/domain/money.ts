/** Up to R$ 1 bilhão per sale: anything above is a typo. */
export const MAX_SALE_CENTS = 100_000_000_000;

/**
 * A value typed the Brazilian way, in cents: "1.500,00", "1500", "1500,5",
 * "R$ 1.500", "97.90". Null when it isn't a positive amount.
 * The panel uses this too, so what it shows is what the server accepts.
 */
export function parseReais(input: unknown): number | null {
  let text = String(input ?? "").trim().replace(/^R\$\s*/i, "").replace(/\s/g, "");
  if (!text || !/^[\d.,]+$/.test(text)) return null;
  if (text.includes(",")) {
    // 1.500,50: dots group thousands, the comma is the decimal mark.
    if (text.indexOf(",") !== text.lastIndexOf(",")) return null;
    const [whole = "", fraction = ""] = text.split(",");
    if (!/^\d{1,3}(\.\d{3})*$|^\d+$/.test(whole) || !/^\d{0,2}$/.test(fraction)) return null;
    text = `${whole.replace(/\./g, "")}.${fraction || "0"}`;
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    // 1.500 or 1.500.000: thousands.
    text = text.replace(/\./g, "");
  } else if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    return null;
  }
  const cents = Math.round(Number(text) * 100);
  return Number.isSafeInteger(cents) && cents > 0 && cents <= MAX_SALE_CENTS ? cents : null;
}

/** A sale value sent as cents by the panel: a positive whole number, up to the cap. */
export function validCents(value: unknown): number | null {
  const cents = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(cents) && cents > 0 && cents <= MAX_SALE_CENTS ? cents : null;
}
