import Image from "next/image";
import { tmdbImage, type TmdbImageSize } from "@/lib/images";
import { cn } from "@/components/ui/cn";

const PALETTES = [
  ["#3b2a17", "#120d08"], ["#1b2440", "#0a0d18"], ["#3a1d2b", "#120910"], ["#1c3330", "#08110f"], ["#2f2a45", "#0e0c18"], ["#402418", "#140b07"],
];

/** Poster with graceful fallback when TMDB has no artwork (or in demo mode). */
export function Poster({ path, title, size = "w342", className, priority, sizes = "(max-width: 640px) 40vw, 200px" }: { path: string | null; title: string; size?: TmdbImageSize; className?: string; priority?: boolean; sizes?: string }) {
  const src = tmdbImage(path, size);
  if (src) {
    return (
      <div className={cn("relative aspect-[2/3] overflow-hidden rounded-2xl bg-ink-800", className)}>
        <Image src={src} alt={`${title} poster`} fill sizes={sizes} priority={priority} className="object-cover" />
      </div>
    );
  }
  const [a, b] = PALETTES[[...title].reduce((s, c) => s + c.charCodeAt(0), 0) % PALETTES.length];
  return (
    <div role="img" aria-label={`${title} (no poster available)`} className={cn("relative flex aspect-[2/3] flex-col justify-end overflow-hidden rounded-2xl p-4", className)} style={{ background: `radial-gradient(120% 80% at 20% 0%, ${a}, ${b})` }}>
      <div className="absolute inset-0 opacity-30" style={{ background: "repeating-linear-gradient(115deg, transparent 0 18px, rgba(255,255,255,0.04) 18px 19px)" }} aria-hidden />
      <svg viewBox="0 0 24 24" className="absolute right-3 top-3 h-6 w-6 text-gold-300/60" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
        <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 9h18M8 5v4m4-4v4m4-4v4" />
      </svg>
      <p className="relative font-display text-lg font-semibold leading-tight text-gold-200 [text-wrap:balance]">{title}</p>
    </div>
  );
}

export function Backdrop({ path, title, className }: { path: string | null; title: string; className?: string }) {
  const src = tmdbImage(path, "w1280");
  return (
    <div className={cn("absolute inset-0 -z-10 overflow-hidden", className)} aria-hidden>
      {src ? (
        <Image src={src} alt="" fill priority sizes="100vw" className="object-cover opacity-45" />
      ) : (
        <div className="absolute inset-0" style={{ background: "radial-gradient(80% 90% at 70% 0%, rgba(232,176,75,0.22), transparent 60%), radial-gradient(60% 70% at 10% 30%, rgba(74,116,240,0.2), transparent 60%)" }} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/80 to-ink-900/30" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink-900/90 via-transparent to-transparent" />
      <span className="sr-only">{title}</span>
    </div>
  );
}
