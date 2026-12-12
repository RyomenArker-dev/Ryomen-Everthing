"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button, LinkButton } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { followMovieAction, toggleWatchlistAction, unfollowMovieAction } from "@/features/user/actions";

export interface FollowState {
  channels: ("email" | "whatsapp")[];
  notifyBookings: boolean;
  notifyRelease: boolean;
}

export function WatchlistButton({ tmdbId, initial, signedIn, size = "md" }: { tmdbId: number; initial: boolean; signedIn: boolean; size?: "sm" | "md" }) {
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  if (!signedIn) return <LinkButton href={`/login?next=/movie/${tmdbId}`} variant="secondary" size={size}>＋ Watchlist</LinkButton>;
  return (
    <Button
      variant="secondary"
      size={size}
      loading={pending}
      aria-pressed={saved}
      onClick={() =>
        start(async () => {
          const next = !saved;
          setSaved(next);
          const r = await toggleWatchlistAction(tmdbId, next);
          if (!r.ok) {
            setSaved(!next);
            toast(r.error, "error");
          } else {
            toast(r.message ?? "Saved");
            router.refresh();
          }
        })
      }
    >
      {saved ? "✓ In watchlist" : "＋ Watchlist"}
    </Button>
  );
}

/** Ticket alert panel: choose channels, booking/release alerts, or cancel. */
export function AlertPanel({ tmdbId, title, signedIn, initial, whatsappVerified, isUpcoming, cityName }: { tmdbId: number; title: string; signedIn: boolean; initial: FollowState | null; whatsappVerified: boolean; isUpcoming: boolean; cityName: string }) {
  const [follow, setFollow] = useState<FollowState | null>(initial);
  const [email, setEmail] = useState(initial ? initial.channels.includes("email") : true);
  const [whatsapp, setWhatsapp] = useState(initial ? initial.channels.includes("whatsapp") : false);
  const [bookings, setBookings] = useState(initial?.notifyBookings ?? true);
  const [release, setRelease] = useState(initial?.notifyRelease ?? isUpcoming);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();

  if (!signedIn) {
    return (
      <div className="surface p-5">
        <p className="eyebrow">Ticket Radar</p>
        <h2 className="mt-2 text-xl font-semibold">Get alerted when bookings open</h2>
        <p className="mt-2 text-sm text-muted">We&apos;ll message you on WhatsApp or email the moment a verified booking source in {cityName} opens tickets for {title}.</p>
        <LinkButton href={`/signup?next=/movie/${tmdbId}`} className="mt-4 w-full">Create a free account</LinkButton>
        <p className="mt-3 text-center text-xs text-muted">Already have one? <Link href={`/login?next=/movie/${tmdbId}`} className="font-semibold text-gold-300 hover:underline">Sign in</Link></p>
      </div>
    );
  }

  const save = () =>
    start(async () => {
      const channels = [...(email ? (["email"] as const) : []), ...(whatsapp ? (["whatsapp"] as const) : [])];
      const r = await followMovieAction({ tmdbId, channels, notifyBookings: bookings, notifyRelease: release });
      if (r.ok) {
        setFollow({ channels, notifyBookings: bookings, notifyRelease: release });
        toast(r.message ?? "Alerts saved");
        router.refresh();
      } else toast(r.error, "error");
    });

  const cancel = () =>
    start(async () => {
      const r = await unfollowMovieAction(tmdbId);
      if (r.ok) {
        setFollow(null);
        toast(r.message ?? "Alerts cancelled");
        router.refresh();
      } else toast(r.error, "error");
    });

  return (
    <div className="surface p-5" aria-labelledby="alert-heading">
      <div className="flex items-center justify-between gap-2">
        <p className="eyebrow">Ticket Radar</p>
        {follow && <span className="rounded-full bg-success/15 px-2.5 py-1 text-xs font-bold text-success">● Alerts on</span>}
      </div>
      <h2 id="alert-heading" className="mt-2 text-xl font-semibold">{follow ? "Your alerts for this movie" : "Alert me when tickets open"}</h2>
      <fieldset className="mt-4 space-y-3">
        <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-subtle">What to send</legend>
        <Checkbox label="Bookings open" description={`When a verified source in ${cityName} opens tickets`} checked={bookings} onChange={(e) => setBookings(e.target.checked)} />
        <Checkbox label="Release reminder" description="The day before release" checked={release} onChange={(e) => setRelease(e.target.checked)} />
      </fieldset>
      <fieldset className="mt-5 space-y-3">
        <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-subtle">How to reach me</legend>
        <Checkbox label="Email" checked={email} onChange={(e) => setEmail(e.target.checked)} />
        <Checkbox
          label="WhatsApp"
          description={whatsappVerified ? "Sent to your verified number. Reply STOP any time." : <>Verify your number first in <Link className="font-semibold text-gold-300 underline" href="/dashboard/notifications">notification settings</Link>.</>}
          checked={whatsapp}
          disabled={!whatsappVerified}
          onChange={(e) => setWhatsapp(e.target.checked)}
        />
      </fieldset>
      <p className="mt-4 text-xs text-muted">By saving, you agree to receive these alerts. You can change or cancel them at any time.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={save} loading={pending} disabled={!email && !whatsapp} className="flex-1">{follow ? "Update alerts" : "Turn on alerts"}</Button>
        {follow && <Button variant="ghost" onClick={cancel} disabled={pending}>Cancel alerts</Button>}
      </div>
    </div>
  );
}

/** One-tap "remind me" for lists: email alerts for bookings + release. */
export function QuickAlertButton({ tmdbId, signedIn, initial }: { tmdbId: number; signedIn: boolean; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  const toast = useToast();
  if (!signedIn) return <LinkButton href={`/login?next=/upcoming`} variant="secondary" size="sm">🔔 Alert me</LinkButton>;
  return (
    <Button
      size="sm"
      variant={on ? "secondary" : "primary"}
      loading={pending}
      aria-pressed={on}
      onClick={() =>
        start(async () => {
          const r = on ? await unfollowMovieAction(tmdbId) : await followMovieAction({ tmdbId, channels: ["email"], notifyBookings: true, notifyRelease: true });
          if (r.ok) {
            setOn(!on);
            toast(r.message ?? "Saved");
          } else toast(r.error, "error");
        })
      }
    >
      {on ? "✓ Following" : "🔔 Alert me"}
    </Button>
  );
}
