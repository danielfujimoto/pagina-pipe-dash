/**
 * Where a lead came from, in words a business owner reads at a glance, derived
 * from what the page saw: the UTMs of the link, the ad click IDs (fbclid from
 * Meta, gclid from Google Ads) and the page that sent the person (referrer).
 * The raw values are kept on the lead too; this is only the label.
 *
 * Order of evidence: a paid click first (UTM medium or a click ID), then the
 * UTM source, then the referrer. UTMs always win over guessing, which is why
 * docs/como-funciona.md asks for a UTM on every link the business shares.
 */
export const ORIGENS = {
  meta_ads: "Anúncio Meta",
  google_ads: "Google Ads",
  instagram: "Instagram",
  google_organico: "Google orgânico",
  direto: "Indicação/Direto",
  outro: "Outro",
} as const;

export type Origem = keyof typeof ORIGENS;

export function isOrigem(value: unknown): value is Origem {
  return typeof value === "string" && Object.hasOwn(ORIGENS, value);
}

export type OriginInput = {
  utm_source?: string | null;
  utm_medium?: string | null;
  fbclid?: string | null;
  gclid?: string | null;
  referrer?: string | null;
  /** This site's own host: a referrer from it is not an origin. */
  selfHost?: string | null;
};

const PAID_MEDIUM = /^(cpc|ppc|cpm|cpv|paid|paid[-_ ]?social|paid[-_ ]?search|paidsocial|paidsearch|ads?|anuncio|anúncio|display|banner|social[-_ ]?paid)$/;
const META_SOURCE = /^(facebook|fb|meta|instagram|ig|insta|messenger|audience[-_ ]?network|an)$/;
const INSTAGRAM_SOURCE = /^(instagram|ig|insta)$/;
const GOOGLE_SOURCE = /^(google|adwords|google[-_ ]?ads|youtube)$/;
const DIRECT_SOURCE = /^(whatsapp|wa|zap|indicacao|indicação|referral|direto|direct|email|e-mail|newsletter|qr|qrcode|qr[-_ ]?code)$/;

function norm(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function hostOf(url: string | null | undefined) {
  const text = (url ?? "").trim();
  if (!text) return "";
  try {
    return new URL(text).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

const isGoogleHost = (host: string) => /(^|\.)google\.[a-z.]+$/.test(host) || host === "googleadservices.com";
const isInstagramHost = (host: string) => host === "instagram.com" || host.endsWith(".instagram.com");

export function deriveOrigem(input: OriginInput): Origem {
  const source = norm(input.utm_source);
  const medium = norm(input.utm_medium);
  const paid = PAID_MEDIUM.test(medium);

  // 1. A paid click. The click ID says which platform even without UTMs.
  if (input.gclid?.trim() || (paid && GOOGLE_SOURCE.test(source))) return "google_ads";
  if (paid && META_SOURCE.test(source)) return "meta_ads";
  if (paid) return "outro";
  if (input.fbclid?.trim() && !source) {
    // Meta adds fbclid to every outbound click; from Instagram's app without a paid UTM it's usually the bio or a story.
    return isInstagramHost(hostOf(input.referrer)) ? "instagram" : "meta_ads";
  }

  // 2. A UTM without a paid medium: the source says it.
  if (source) {
    if (INSTAGRAM_SOURCE.test(source)) return "instagram";
    if (source === "google") return "google_organico";
    if (DIRECT_SOURCE.test(source)) return "direto";
    return "outro";
  }

  // 3. No UTM: the page that sent them.
  const host = hostOf(input.referrer);
  const self = norm(input.selfHost).replace(/:\d+$/, "").replace(/^www\./, "");
  if (!host || (self && host === self)) return "direto";
  if (isGoogleHost(host)) return "google_organico";
  if (isInstagramHost(host)) return "instagram";
  return "outro";
}
