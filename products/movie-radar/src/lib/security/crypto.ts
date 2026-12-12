import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function hmacHex(secret: string | Buffer, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function hmacBase64Url(secret: string | Buffer, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Meta (WhatsApp Cloud API) webhook signature: header
 * `X-Hub-Signature-256: sha256=<hex HMAC-SHA256 of the raw body with the app secret>`.
 */
export function verifyMetaSignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header || !header.startsWith("sha256=")) return false;
  return safeEqual(header.slice(7), hmacHex(appSecret, rawBody));
}

/**
 * Resend webhooks are signed with Svix: `svix-id`, `svix-timestamp`,
 * `svix-signature` ("v1,<base64>" entries, space separated). The secret is
 * "whsec_<base64>". Signed content: `${id}.${timestamp}.${body}`.
 */
export function verifySvixSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(nowSeconds - ts) > toleranceSeconds) return false;
  const key = Buffer.from(secret.startsWith("whsec_") ? secret.slice(6) : secret, "base64");
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`).digest("base64");
  return signature.split(" ").some((part) => {
    const [version, sig] = part.split(",");
    return version === "v1" && typeof sig === "string" && safeEqual(sig, expected);
  });
}
