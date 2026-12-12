import type { Metadata } from "next";
import { Stat } from "@/components/ui/Card";
import { Notice } from "@/components/ui/States";
import { RankList } from "@/components/manage/RankList";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { adminAnalytics } from "@/lib/admin/analytics";
import { isDemoMode } from "@/lib/env";

export const metadata: Metadata = { title: "Admin analytics", robots: { index: false } };

export default async function AdminHome() {
  await requirePermission("analytics.read");
  const { service } = await getDb();
  const a = await adminAnalytics(service);
  return (
    <div className="space-y-8">
      {isDemoMode() && <Notice tone="info">Demo mode: figures reflect the in-memory demo store, which resets when the server restarts.</Notice>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Registered users" value={a.users.registered} hint={`${a.users.new30} new in 30 days`} />
        <Stat label="Active users" value={a.users.active7} hint="seen in the last 7 days" />
        <Stat label="Ticket alert subscriptions" value={a.alerts.subscriptions} hint={`${a.alerts.email} email · ${a.alerts.whatsapp} WhatsApp`} />
        <Stat label="Verified WhatsApp numbers" value={a.users.whatsappVerified} />
        <Stat label="Emails sent (30d)" value={a.notifications30d.email.sent} hint={`${a.notifications30d.email.failed} failed${a.notifications30d.email.simulated ? ` · ${a.notifications30d.email.simulated} simulated` : ""}`} />
        <Stat label="WhatsApp sent (30d)" value={a.notifications30d.whatsapp.sent} hint={`${a.notifications30d.whatsapp.failed} failed${a.notifications30d.whatsapp.simulated ? ` · ${a.notifications30d.whatsapp.simulated} simulated` : ""}`} />
        <Stat label="Cinema owners" value={a.owners.approved} hint={`${a.owners.pending} awaiting review`} />
        <Stat label="Owner updates (30d)" value={a.owners.updates30d} hint="availability changes by owners" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <RankList title="Most followed movies" items={a.mostFollowedMovies} unit="alerts" />
        <RankList title="Most watchlisted" items={a.mostWatchlisted} unit="users" />
        <RankList title="Most followed cinemas" items={a.mostFollowedCinemas} unit="followers" />
        <RankList title="Popular genres (Movie DNA)" items={a.popularGenres} unit="users" />
        <RankList title="Popular languages (Movie DNA)" items={a.popularLanguages} unit="users" />
      </div>
    </div>
  );
}
