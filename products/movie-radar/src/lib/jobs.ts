import "server-only";
import type { Db } from "@/lib/db/types";
import { must } from "@/lib/db/types";
import { syncPolledSources } from "@/lib/booking/service";
import { enqueueReleaseReminders, enqueue, fanOutPending } from "@/lib/notifications/fanout";
import { processQueue, releaseStuck } from "@/lib/notifications/dispatcher";
import { dispatchDeps } from "@/lib/notifications/deps";
import { canNotify } from "@/lib/notifications/consent";
import { getRecommendations } from "@/lib/recommendations/service";
import { notificationIdempotencyKey } from "@/lib/booking/events";
import type { NotificationPreferencesRow } from "@/types/db";
import { recordJobRun } from "@/lib/ops";

export const JOBS = ["dispatch", "sync-providers", "release-reminders", "weekly-digest"] as const;
export type JobName = (typeof JOBS)[number];

async function weeklyDigest(db: Db) {
  const prefs = must(await db.from("notification_preferences").select("*").eq("weekly_digest", true).eq("email_enabled", true), "digest prefs") as NotificationPreferencesRow[];
  const week = (() => {
    const d = new Date();
    const onejan = Date.UTC(d.getUTCFullYear(), 0, 1);
    return `${d.getUTCFullYear()}-w${Math.ceil(((d.getTime() - onejan) / 86400000 + 1) / 7)}`;
  })();
  let queued = 0;
  for (const p of prefs) {
    if (!(await canNotify(db, p, "email", "weekly_digest")).ok) continue;
    const recs = await getRecommendations(db, p.user_id, "te", 6);
    if (!recs.items.length) continue;
    const r = await enqueue(db, {
      userId: p.user_id, channel: "email", template: "weekly_digest",
      payload: { items: recs.items.map((i) => ({ title: i.movie.title, tmdbId: i.movie.tmdbId, posterPath: i.movie.posterPath, explanation: i.explanation })) },
      idempotencyKey: notificationIdempotencyKey({ userId: p.user_id, channel: "email", template: "weekly_digest", movieId: "-", extra: week }),
    });
    if (r.queued) queued++;
  }
  return { queued };
}

export async function runJob(db: Db, job: JobName) {
  return recordJobRun(db, job, async () => {
    switch (job) {
      case "dispatch": {
        await releaseStuck(db);
        const fannedOut = await fanOutPending(db);
        const summary = await processQueue(db, dispatchDeps(), { batchSize: 100 });
        return { fannedOut, ...summary };
      }
      case "sync-providers": {
        const sources = await syncPolledSources(db);
        const fannedOut = await fanOutPending(db);
        return { sources, fannedOut };
      }
      case "release-reminders":
        return { queued: await enqueueReleaseReminders(db) };
      case "weekly-digest":
        return weeklyDigest(db);
    }
  });
}
