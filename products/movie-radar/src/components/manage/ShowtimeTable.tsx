import Link from "next/link";
import { AvailabilityBadge } from "@/components/movie/AvailabilityBadge";
import { Badge } from "@/components/ui/Badge";
import { dateLabel, timeLabel } from "@/components/movie/format";
import type { AvailabilityView } from "@/lib/db/repo/cinemas";

export function ShowtimeTable({ rows, showCinema = false }: { rows: AvailabilityView[]; showCinema?: boolean }) {
  if (!rows.length) return <p className="text-sm text-muted">No upcoming showtimes recorded.</p>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b border-line bg-ink-850 text-xs uppercase tracking-wide text-subtle">
          <tr>
            <th className="px-4 py-3">Movie</th>
            {showCinema && <th className="px-4 py-3">Cinema</th>}
            <th className="px-4 py-3">Show</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Verification</th>
            <th className="px-4 py-3">Last checked</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ showtime: s, movie, cinema }) => (
            <tr key={s.id} className="border-b border-line/60 last:border-0">
              <td className="px-4 py-3 font-semibold">{movie ? <Link href={`/movie/${movie.tmdbId}`} className="hover:text-gold-200">{movie.title}</Link> : "—"}</td>
              {showCinema && <td className="px-4 py-3">{cinema.name}</td>}
              <td className="whitespace-nowrap px-4 py-3">{dateLabel(s.show_date)} · {timeLabel(s.show_time)}{s.screen_name && <span className="text-muted"> · {s.screen_name}</span>}{s.format && <span className="text-muted"> · {s.format}</span>}</td>
              <td className="px-4 py-3"><AvailabilityBadge status={s.availability} />{s.booking_url && <a href={s.booking_url} target="_blank" rel="noopener noreferrer nofollow" className="ml-2 text-xs text-gold-300 hover:underline">link</a>}</td>
              <td className="px-4 py-3"><Badge tone={s.verification_status === "verified" ? "success" : s.verification_status === "pending" ? "warning" : "danger"}>{s.verification_status}</Badge></td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">{new Date(s.last_checked_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Kolkata" })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
