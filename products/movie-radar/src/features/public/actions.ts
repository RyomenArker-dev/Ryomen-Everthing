"use server";

import { getDb } from "@/lib/db";
import { appSecret } from "@/lib/env";
import { readUnsubscribeToken } from "@/lib/security/tokens";
import { applyEmailUnsubscribe } from "@/lib/notifications/unsubscribe";
import { limit, safely } from "../guard";
import { done, fail, type ActionResult } from "../result";

const LABELS: Record<string, string> = {
  booking_alerts: "ticket booking alerts", release_reminders: "release reminders", weekly_digest: "weekly recommendations", marketing: "news and offers", all: "all Movie Radar emails",
};

/** Unsubscribe from a signed email link. Works without signing in. */
export async function unsubscribeAction(_prev: ActionResult, form: FormData): Promise<ActionResult> {
  return (await safely(async () => {
    await limit("mutation");
    const parsed = readUnsubscribeToken(String(form.get("token") ?? ""), appSecret());
    if (!parsed) return fail("This unsubscribe link is invalid or has expired. You can manage emails from your notification settings.");
    const scope = form.get("everything") === "on" ? "all" : parsed.scope;
    const { service } = await getDb();
    await applyEmailUnsubscribe(service, parsed.userId, scope);
    return done(`You've been unsubscribed from ${LABELS[scope]}.`);
  })) as ActionResult;
}
