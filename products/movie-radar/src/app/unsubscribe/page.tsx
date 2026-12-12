import type { Metadata } from "next";
import Link from "next/link";
import { UnsubscribeForm } from "@/components/forms/UnsubscribeForm";
import { Notice } from "@/components/ui/States";
import { appSecret } from "@/lib/env";
import { readUnsubscribeToken } from "@/lib/security/tokens";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

const LABELS: Record<string, string> = {
  booking_alerts: "ticket booking alerts", release_reminders: "release reminders", weekly_digest: "weekly recommendations", marketing: "news and offers", all: "all Movie Radar emails",
};

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const parsed = readUnsubscribeToken(token, appSecret());
  return (
    <div className="container-page max-w-xl py-16">
      <h1 className="text-3xl font-semibold">Email preferences</h1>
      <div className="surface mt-6 p-6">
        {parsed ? <UnsubscribeForm token={token} label={LABELS[parsed.scope]} /> : <Notice tone="warning">This unsubscribe link is invalid or has expired.</Notice>}
      </div>
      <p className="mt-6 text-sm text-muted">Signed in? Manage everything in <Link href="/dashboard/notifications" className="text-gold-300 underline">notification settings</Link>.</p>
    </div>
  );
}
