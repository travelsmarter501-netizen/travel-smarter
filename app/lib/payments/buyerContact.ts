/**
 * The buyer's full name and mobile number, asked for on the checkout pages because Grow requires both on every payment page
 * (createPaymentProcess: pageField[fullName] "at least two names", pageField[phone] "a valid Israeli mobile number"; error 717 otherwise),
 * and its go-live review checks that the site validates them before sending.
 *
 * Neither is stored by this site: they go to the payment provider only. Plain functions, safe for the browser and the server (the server
 * re-checks whatever the browser sent).
 */

const NAME_PART = /^[\p{L}\p{M}'’.-]+$/u;

/** "  Ahmad   Haddad " -> "Ahmad Haddad"; null unless it has at least two words of letters (any script), at most 60 characters. */
export function normalizeFullName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim();
  if (name.length < 4 || name.length > 60) return null;
  const parts = name.split(" ");
  if (parts.length < 2) return null;
  if (!parts.every((part) => NAME_PART.test(part) && /\p{L}/u.test(part))) return null;
  if (parts.filter((part) => [...part].filter((ch) => /\p{L}/u.test(ch)).length >= 2).length < 2) return null;
  return name;
}

/** "050-123 4567", "+972 50 1234567", "972501234567" -> "0501234567"; null unless it is an Israeli mobile number (05X + 7 digits). */
export function normalizeIsraeliMobile(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Arabic-Indic and Persian digits typed on an Arabic keyboard count as digits.
  const western = value.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  const compact = western.replace(/[\s\-().‎‏]/g, "");
  if (!/^\+?\d+$/.test(compact)) return null;
  let digits = compact.replace(/^\+/, "");
  if (digits.startsWith("00972")) digits = `0${digits.slice(5)}`;
  else if (digits.startsWith("972")) digits = `0${digits.slice(3)}`;
  return /^05\d{8}$/.test(digits) ? digits : null;
}

/** Arabic fallbacks; the checkout pages show t.checkout.errors[code] in the visitor's language. */
export const INVALID_BUYER_CONTACT_AR = "اكتب اسمك الكامل (اسمين على الأقل) ورقم موبايل إسرائيلي صحيح (05X).";
export const TERMS_NOT_ACCEPTED_AR = "لازم توافق على شروط الاستخدام وسياسة الخصوصية قبل الدفع.";
