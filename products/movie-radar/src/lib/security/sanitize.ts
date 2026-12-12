const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

/** Collapse whitespace, strip control characters and cap length of user text. */
export function cleanText(value: string, max = 500): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Only allow absolute https URLs (no javascript:, data:, http:). */
export function safeHttpsUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Relative in-app redirect targets only (prevents open redirects). */
export function safeNextPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return "***";
  return `${user.slice(0, 2)}***@${domain}`;
}

export function maskPhone(phone: string): string {
  return phone.length > 6 ? `${phone.slice(0, 3)}******${phone.slice(-3)}` : "***";
}

export function slugify(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "cinema";
}

/** Normalise an Indian or international number to E.164 (+919876543210). */
export function normalisePhone(value: string): string | null {
  const digits = value.replace(/[^\d+]/g, "");
  let e164: string;
  if (digits.startsWith("+")) e164 = "+" + digits.slice(1).replace(/\D/g, "");
  else if (/^0?[6-9]\d{9}$/.test(digits)) e164 = "+91" + digits.replace(/^0/, "");
  else if (/^91[6-9]\d{9}$/.test(digits)) e164 = "+" + digits;
  else return null;
  return /^\+[1-9]\d{7,14}$/.test(e164) ? e164 : null;
}
