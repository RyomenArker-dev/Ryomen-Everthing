import type { NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getServiceDb } from "@/lib/db";
import { verifySvixSignature } from "@/lib/security/crypto";
import { handleResendWebhook, type ResendWebhookBody } from "@/lib/notifications/webhooks";
import { LIMITS } from "@/lib/security/rate-limit";
import { json, limited, readRawBody } from "@/lib/http";
import { reportError } from "@/lib/ops";

/** Resend delivery events (delivered, bounced, complained), signed via Svix. */
export async function POST(req: NextRequest) {
  const tooMany = limited(req, "resend-webhook", LIMITS.webhook);
  if (tooMany) return tooMany;
  const secret = env().RESEND_WEBHOOK_SECRET;
  if (!secret) return json({ error: "not_configured" }, 503);
  const raw = await readRawBody(req);
  if (raw === null) return json({ error: "too_large" }, 413);
  const ok = verifySvixSignature(raw, { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") }, secret);
  if (!ok) return json({ error: "invalid_signature" }, 401);
  let body: ResendWebhookBody;
  try {
    body = JSON.parse(raw) as ResendWebhookBody;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  try {
    return json({ ok: true, ...(await handleResendWebhook(getServiceDb(), body)) });
  } catch (error) {
    await reportError(null, "webhook.resend", error);
    return json({ error: "internal" }, 500);
  }
}
