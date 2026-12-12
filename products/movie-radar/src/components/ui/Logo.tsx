import { cn } from "./cn";

/** Radar-sweep mark: concentric rings, a sweeping beam and a "ticket" blip. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-8 w-8", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <linearGradient id="mr-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F8DFA6" />
          <stop offset="1" stopColor="#C98F2B" />
        </linearGradient>
        <radialGradient id="mr-beam" cx="32" cy="32" r="28" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#E8B04B" stopOpacity="0.9" />
          <stop offset="1" stopColor="#E8B04B" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="#0B0B0F" stroke="url(#mr-ring)" strokeWidth="3" />
      <circle cx="32" cy="32" r="19" fill="none" stroke="#E8B04B" strokeOpacity="0.35" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="9" fill="none" stroke="#E8B04B" strokeOpacity="0.5" strokeWidth="1.5" />
      <path d="M32 32 L32 4 A28 28 0 0 1 56.2 18 Z" fill="url(#mr-beam)" />
      <circle cx="32" cy="32" r="3" fill="#F2C877" />
      <rect x="40" y="13" width="9" height="6" rx="1.5" fill="#6F97FF" transform="rotate(30 44.5 16)" />
    </svg>
  );
}

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span className="font-display text-[1.15rem] font-semibold tracking-[0.14em] text-text">
          MOVIE<span className="text-gold-400"> RADAR</span>
        </span>
      )}
    </span>
  );
}
