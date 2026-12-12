"use client";

import { useEffect, useState } from "react";

/** Live countdown to a confirmed release date (midnight IST). */
export function Countdown({ date, compact = false }: { date: string; compact?: boolean }) {
  const target = Date.parse(`${date}T00:00:00+05:30`);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    // Defer the first tick so server and client markup match during hydration.
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (now === null) return <span className="text-sm text-muted" aria-hidden>…</span>;
  const diff = Math.max(0, target - now);
  if (diff === 0) return <span className="text-sm font-semibold text-success">Out now</span>;
  const d = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  if (compact) return <span className="tabular-nums text-sm font-semibold text-signal-300">{d}d {h}h {m}m</span>;
  return (
    <div className="flex gap-2" role="timer" aria-label={`${d} days ${h} hours ${m} minutes until release`}>
      {[[d, "days"], [h, "hrs"], [m, "min"], [s, "sec"]].map(([v, l]) => (
        <div key={l as string} className="min-w-14 rounded-xl bg-white/[0.05] px-2 py-2 text-center ring-1 ring-inset ring-line">
          <div className="font-display text-2xl font-semibold tabular-nums text-text">{String(v).padStart(2, "0")}</div>
          <div className="text-[0.65rem] font-bold uppercase tracking-wider text-subtle">{l}</div>
        </div>
      ))}
    </div>
  );
}
