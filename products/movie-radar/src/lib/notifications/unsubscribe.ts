import type { Db } from "@/lib/db/types";
import type { UnsubscribeScope } from "@/lib/security/tokens";
import { recordConsent, type Purpose } from "./consent";

const FLAGS: Record<Purpose, string> = {
  booking_alerts: "booking_alerts",
  release_reminders: "release_reminders",
  weekly_digest: "weekly_digest",
  marketing: "marketing_opt_in",
};

/** Apply an email unsubscribe link: turn the flag off and record the revocation. */
export async function applyEmailUnsubscribe(db: Db, userId: string, scope: UnsubscribeScope): Promise<Purpose[]> {
  const purposes: Purpose[] = scope === "all" ? ["booking_alerts", "release_reminders", "weekly_digest", "marketing"] : [scope];
  const patch: Record<string, boolean> = {};
  for (const p of purposes) patch[FLAGS[p]] = false;
  if (scope === "all") patch.email_enabled = false;
  await db.from("notification_preferences").update(patch).eq("user_id", userId);
  for (const purpose of purposes) {
    await recordConsent(db, { userId, channel: "email", purpose, status: "revoked", source: "email_unsubscribe" });
  }
  await db.from("notification_queue").update({ status: "cancelled", last_error: "unsubscribed" }).eq("user_id", userId).eq("channel", "email").eq("status", "pending");
  return purposes;
}
