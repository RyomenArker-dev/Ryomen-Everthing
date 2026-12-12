"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { toggleCinemaFollowAction } from "@/features/user/actions";

export function CinemaFollowButton({ cinemaId, slug, signedIn, initial, initialNotify = false, size = "md" }: { cinemaId: string; slug: string; signedIn: boolean; initial: boolean; initialNotify?: boolean; size?: "sm" | "md" }) {
  const [following, setFollowing] = useState(initial);
  const [notify, setNotify] = useState(initialNotify);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  if (!signedIn) return <LinkButton href={`/login?next=/cinemas/${slug}`} variant="secondary" size={size}>Follow cinema</LinkButton>;
  const run = (nextFollow: boolean, nextNotify: boolean) =>
    start(async () => {
      const r = await toggleCinemaFollowAction(cinemaId, nextFollow, nextNotify);
      if (r.ok) {
        setFollowing(nextFollow);
        setNotify(nextNotify);
        toast(r.message ?? "Saved");
        router.refresh();
      } else toast(r.error, "error");
    });
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant={following ? "secondary" : "primary"} size={size} loading={pending} aria-pressed={following} onClick={() => run(!following, following ? false : notify)}>
        {following ? "✓ Following" : "Follow cinema"}
      </Button>
      {following && (
        <Button variant="ghost" size={size} disabled={pending} aria-pressed={notify} onClick={() => run(true, !notify)}>
          {notify ? "🔔 New-booking alerts on" : "🔕 Alert me on new bookings"}
        </Button>
      )}
    </div>
  );
}
