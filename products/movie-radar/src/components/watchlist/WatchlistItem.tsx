"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { followMovieAction, toggleWatchlistAction, unfollowMovieAction } from "@/features/user/actions";
import { cn } from "@/components/ui/cn";

type Channel = "email" | "whatsapp";

export function WatchlistControls({ tmdbId, onWatchlist, follow, whatsappVerified }: { tmdbId: number; onWatchlist: boolean; follow: { channels: Channel[]; notifyBookings: boolean; notifyRelease: boolean } | null; whatsappVerified: boolean }) {
  const [channels, setChannels] = useState<Channel[]>(follow?.channels ?? ["email"]);
  const [bookings, setBookings] = useState(follow?.notifyBookings ?? true);
  const [release, setRelease] = useState(follow?.notifyRelease ?? false);
  const [active, setActive] = useState(Boolean(follow));
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        toast(r.message ?? "Saved");
        after?.();
        router.refresh();
      } else toast(r.error ?? "Failed", "error");
    });

  const pill = (on: boolean) => cn("rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition disabled:opacity-40", on ? "bg-gold-400/15 text-gold-200 ring-gold-400/60" : "text-muted ring-line-strong hover:text-text");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Alert settings">
        <button type="button" className={pill(bookings)} aria-pressed={bookings} onClick={() => setBookings(!bookings)}>Bookings open</button>
        <button type="button" className={pill(release)} aria-pressed={release} onClick={() => setRelease(!release)}>Release reminder</button>
        <span className="mx-1 h-4 w-px bg-line" aria-hidden />
        <button type="button" className={pill(channels.includes("email"))} aria-pressed={channels.includes("email")} onClick={() => setChannels((c) => (c.includes("email") ? c.filter((x) => x !== "email") : [...c, "email"]))}>Email</button>
        <button type="button" className={pill(channels.includes("whatsapp"))} aria-pressed={channels.includes("whatsapp")} disabled={!whatsappVerified} title={whatsappVerified ? undefined : "Verify WhatsApp in notification settings"} onClick={() => setChannels((c) => (c.includes("whatsapp") ? c.filter((x) => x !== "whatsapp") : [...c, "whatsapp"]))}>WhatsApp</button>
      </div>
      {!whatsappVerified && <p className="text-xs text-muted"><Link href="/dashboard/notifications" className="text-gold-300 underline">Verify WhatsApp</Link> to get alerts there too.</p>}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" loading={pending} disabled={!channels.length || (!bookings && !release)} onClick={() => run(() => followMovieAction({ tmdbId, channels, notifyBookings: bookings, notifyRelease: release }), () => setActive(true))}>
          {active ? "Update alerts" : "Turn on alerts"}
        </Button>
        {active && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => unfollowMovieAction(tmdbId), () => setActive(false))}>Cancel alerts</Button>}
        {onWatchlist && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => toggleWatchlistAction(tmdbId, false))}>Remove from watchlist</Button>}
      </div>
    </div>
  );
}
