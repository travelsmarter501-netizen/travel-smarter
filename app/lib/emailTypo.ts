/**
 * Suggests a fix for a likely typo in the domain of an email address ("name@gmial.com" -> "name@gmail.com").
 *
 * Used on the guest checkout email field: a guest's purchase is tied to this address and claimed later from it, so a mistyped
 * domain leaves a paid customer unable to reach their purchase. This is only a hint the buyer can accept or ignore -- it never
 * changes what they typed by itself and never blocks payment.
 *
 * Rules: the domain is compared with a short list of the providers our buyers use. A domain on the list, or on the list of
 * real domains that merely look like one (mail.com, ymail.com ...), gets no suggestion. Otherwise the closest listed domain is
 * suggested when it is one edit away (two for long domains), counting a swap of two neighbouring letters as one edit.
 */

const COMMON_DOMAINS = [
  "gmail.com",
  "hotmail.com",
  "outlook.com",
  "yahoo.com",
  "icloud.com",
  "live.com",
  "msn.com",
  "walla.co.il",
  "walla.com",
  "hotmail.co.il",
  "outlook.co.il",
  "yahoo.co.uk",
] as const;

/** Real domains that are one or two edits from a common one: never "correct" these. */
const KNOWN_REAL_DOMAINS = new Set<string>([
  ...COMMON_DOMAINS,
  "mail.com",
  "email.com",
  "ymail.com",
  "gmx.com",
  "gmx.net",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "zahav.net.il",
  "bezeqint.net",
  "netvision.net.il",
  "012.net.il",
  "post.bgu.ac.il",
]);

/** Optimal string alignment distance (Levenshtein plus adjacent transposition). */
function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = 0; i < rows; i += 1) d[i][0] = i;
  for (let j = 0; j < cols; j += 1) d[0][j] = j;
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/** The corrected full address, or null when there is nothing to suggest. */
export function suggestEmailFix(value: string): string | null {
  const trimmed = value.trim();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0 || at === trimmed.length - 1) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1).toLowerCase();
  if (domain.length < 4 || KNOWN_REAL_DOMAINS.has(domain)) return null;

  let best: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of COMMON_DOMAINS) {
    const distance = editDistance(domain, candidate);
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  if (!best) return null;
  const allowed = best.length >= 9 ? 2 : 1;
  if (bestDistance === 0 || bestDistance > allowed) return null;
  return `${local}@${best}`;
}
