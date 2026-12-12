import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { verifyMetaSignature, verifySvixSignature, hmacHex } from "@/lib/security/crypto";
import { signToken, verifyToken, unsubscribeToken, readUnsubscribeToken } from "@/lib/security/tokens";
import { rateLimit, resetRateLimits } from "@/lib/security/rate-limit";
import { escapeHtml, normalisePhone, safeHttpsUrl, safeNextPath, maskEmail, maskPhone, cleanText } from "@/lib/security/sanitize";
import { can, permissionsFor } from "@/lib/admin/permissions";

describe("webhook signatures", () => {
  it("verifies Meta X-Hub-Signature-256", () => {
    const body = JSON.stringify({ object: "whatsapp_business_account" });
    const header = `sha256=${hmacHex("app-secret", body)}`;
    expect(verifyMetaSignature(body, header, "app-secret")).toBe(true);
    expect(verifyMetaSignature(body + " ", header, "app-secret")).toBe(false);
    expect(verifyMetaSignature(body, header, "wrong-secret")).toBe(false);
    expect(verifyMetaSignature(body, null, "app-secret")).toBe(false);
    expect(verifyMetaSignature(body, "md5=abc", "app-secret")).toBe(false);
  });

  it("verifies Svix (Resend) signatures with timestamp tolerance", () => {
    const secretBytes = Buffer.from("super-secret-key-bytes");
    const secret = `whsec_${secretBytes.toString("base64")}`;
    const body = '{"type":"email.delivered"}';
    const ts = 1_800_000_000;
    const sig = createHmac("sha256", secretBytes).update(`msg_1.${ts}.${body}`).digest("base64");
    const headers = { id: "msg_1", timestamp: String(ts), signature: `v1,bogus v1,${sig}` };
    expect(verifySvixSignature(body, headers, secret, ts)).toBe(true);
    expect(verifySvixSignature(body, headers, secret, ts + 3600)).toBe(false); // replay outside window
    expect(verifySvixSignature(body.replace("delivered", "bounced"), headers, secret, ts)).toBe(false);
    expect(verifySvixSignature(body, { ...headers, signature: null }, secret, ts)).toBe(false);
  });
});

describe("signed tokens", () => {
  it("round-trips and rejects tampering or expiry", () => {
    const t = signToken({ u: "user-1", exp: Math.floor(Date.now() / 1000) + 60 }, "s3cret-s3cret-s3cret");
    expect(verifyToken(t, "s3cret-s3cret-s3cret")?.u).toBe("user-1");
    expect(verifyToken(t, "other-secret-value!!")).toBeNull();
    expect(verifyToken(t.replace(/^./, "x"), "s3cret-s3cret-s3cret")).toBeNull();
    expect(verifyToken(signToken({ u: "x", exp: 1 }, "k"), "k")).toBeNull();
  });
  it("encodes unsubscribe scope", () => {
    const token = unsubscribeToken("u1", "weekly_digest", "secret-secret-secret");
    expect(readUnsubscribeToken(token, "secret-secret-secret")).toEqual({ userId: "u1", scope: "weekly_digest" });
    expect(readUnsubscribeToken(signToken({ u: "u1", k: "demo" }, "secret-secret-secret"), "secret-secret-secret")).toBeNull();
  });
});

describe("rate limiting", () => {
  it("blocks after the limit within a window and resets after it", () => {
    resetRateLimits();
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("k", 3, 1000, now).ok).toBe(true);
    const blocked = rateLimit("k", 3, 1000, now + 10);
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(rateLimit("k", 3, 1000, now + 1001).ok).toBe(true);
    expect(rateLimit("other", 3, 1000, now).ok).toBe(true);
  });
});

describe("sanitisation", () => {
  it("escapes HTML", () => expect(escapeHtml(`<img src=x onerror="a">'`)).toBe("&lt;img src=x onerror=&quot;a&quot;&gt;&#39;"));
  it("accepts only https URLs", () => {
    expect(safeHttpsUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpsUrl("http://example.com")).toBeNull();
    expect(safeHttpsUrl("https://user:pw@example.com")).toBeNull();
  });
  it("prevents open redirects", () => {
    expect(safeNextPath("/watchlist")).toBe("/watchlist");
    expect(safeNextPath("//evil.com")).toBe("/dashboard");
    expect(safeNextPath("https://evil.com")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.com")).toBe("/dashboard");
  });
  it("normalises Indian mobile numbers", () => {
    expect(normalisePhone("98765 43210")).toBe("+919876543210");
    expect(normalisePhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalisePhone("09876543210")).toBe("+919876543210");
    expect(normalisePhone("12345")).toBeNull();
  });
  it("masks PII for logs", () => {
    expect(maskEmail("person@example.com")).toBe("pe***@example.com");
    expect(maskPhone("+919876543210")).toBe("+91******210");
    expect(cleanText("  a\u0000b   c ")).toBe("ab c");
  });
});

describe("admin permissions", () => {
  it("grants by role", () => {
    expect(can(["super_admin"], "roles.manage")).toBe(true);
    expect(can(["admin"], "roles.manage")).toBe(false);
    expect(can(["admin"], "users.manage")).toBe(true);
    expect(can(["moderator"], "cinemas.manage")).toBe(true);
    expect(can(["moderator"], "users.manage")).toBe(false);
    expect(can(["analyst"], "showtimes.manage")).toBe(false);
    expect(can([], "analytics.read")).toBe(false);
    expect(permissionsFor(["analyst", "moderator"]).has("users.read")).toBe(true);
  });
});
