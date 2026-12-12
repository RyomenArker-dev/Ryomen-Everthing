import { NextResponse, type NextRequest } from "next/server";
import { env, features } from "@/lib/env";
import { getServiceDb } from "@/lib/db";
import { safeEqual, verifyMetaSignature } from "@/lib/security/crypto";
import { handleWhatsAppWebhook, type WhatsAppWebhookBody } from "@/lib/notifications/webhooks";
import { LIMITS } from "@/lib/security/rate-limit";
import { json, limited, readRawBody } from "@/lib/http";
import { reportError } from "@/lib/ops";

/** Meta webhook verification handshake. */
export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const token = env().WHATSAPP_VERIFY_TOKEN;
  if (!token) return new NextResponse("Not configured", { status: 503 });
  if (p.get("hub.mode") === "subscribe" && safeEqual(p.get("hub.verify_token") ?? "", token)) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "content-type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** Delivery statuses and inbound messages (STOP opt-outs). Signed with X-Hub-Signature-256. */
export async function POST(req: NextRequest) {
  const tooMany = limited(req, "wa-webhook", LIMITS.webhook);
  if (tooMany) return tooMany;
  if (!features.whatsappWebhook()) return json({ error: "not_configured" }, 503);
  const raw = await readRawBody(req);
  if (raw === null) return json({ error: "too_large" }, 413);
  if (!verifyMetaSignature(raw, req.headers.get("x-hub-signature-256"), env().WHATSAPP_APP_SECRET!)) return json({ error: "invalid_signature" }, 401);
  let body: WhatsAppWebhookBody;
  try {
    body = JSON.parse(raw) as WhatsAppWebhookBody;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  try {
    const db = getServiceDb();
    const result = await handleWhatsAppWebhook(db, body);
    return json({ ok: true, ...result });
  } catch (error) {
    await reportError(null, "webhook.whatsapp", error);
    // 500 makes Meta retry; handlers are idempotent so retries are safe.
    return json({ error: "internal" }, 500);
  }
}
