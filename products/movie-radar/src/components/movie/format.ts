import { languageName } from "@/lib/constants";

export function releaseLabel(date: string | null): string {
  if (!date) return "Release date TBA";
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function yearOf(date: string | null): string | null {
  return date ? date.slice(0, 4) : null;
}

export function runtimeLabel(minutes: number | null): string | null {
  if (!minutes) return null;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function metaLine(m: { releaseDate: string | null; originalLanguage: string | null }): string {
  return [yearOf(m.releaseDate), languageName(m.originalLanguage)].filter(Boolean).join(" · ");
}

export function daysUntil(date: string | null, today = new Date()): number | null {
  if (!date) return null;
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((Date.parse(date + "T00:00:00Z") - t) / 86_400_000);
}

export function timeLabel(time: string | null): string {
  if (!time) return "Times on booking page";
  const [h, m] = time.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function dateLabel(date: string): string {
  return new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}
