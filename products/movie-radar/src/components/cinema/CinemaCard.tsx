import Link from "next/link";
import type { CinemaRow } from "@/types/db";
import { Badge } from "@/components/ui/Badge";

export function mapLink(c: Pick<CinemaRow, "map_url" | "latitude" | "longitude" | "name" | "address">): string {
  if (c.map_url) return c.map_url;
  if (c.latitude !== null && c.longitude !== null) return `https://www.google.com/maps/search/?api=1&query=${c.latitude},${c.longitude}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${c.name}, ${c.address}`)}`;
}

export function CinemaCard({ cinema, openCount, following, children }: { cinema: CinemaRow; openCount: number; following?: boolean; children?: React.ReactNode }) {
  return (
    <article className="surface flex h-full flex-col p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-xl font-semibold"><Link href={`/cinemas/${cinema.slug}`} className="hover:text-gold-200">{cinema.name}</Link></h2>
        <Badge tone="success">Verified</Badge>
      </div>
      <address className="mt-2 text-sm not-italic text-muted">{cinema.address}</address>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        {cinema.screens && <Badge tone="muted">{cinema.screens} screen{cinema.screens > 1 ? "s" : ""}</Badge>}
        {openCount > 0 ? <Badge tone="success" dot>{openCount} movie{openCount > 1 ? "s" : ""} bookable</Badge> : <Badge tone="muted">No open bookings</Badge>}
        {following && <Badge tone="gold">Following</Badge>}
      </div>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-5">
        <Link href={`/cinemas/${cinema.slug}`} className="text-sm font-semibold text-gold-300 hover:underline">Showtimes →</Link>
        <a href={mapLink(cinema)} target="_blank" rel="noopener noreferrer" className="text-sm text-muted hover:text-text">Map ↗</a>
        {children}
      </div>
    </article>
  );
}
