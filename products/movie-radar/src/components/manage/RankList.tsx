import Link from "next/link";
import type { Ranked } from "@/lib/admin/analytics";

export function RankList({ title, items, unit }: { title: string; items: Ranked[]; unit: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <section className="surface p-5" aria-label={title}>
      <h2 className="text-base font-semibold">{title}</h2>
      {items.length ? (
        <ol className="mt-4 space-y-3">
          {items.map((i, n) => (
            <li key={`${i.label}-${n}`} className="text-sm">
              <div className="flex justify-between gap-3">
                <span className="truncate">{i.href ? <Link href={i.href} className="hover:text-gold-200">{i.label}</Link> : i.label}</span>
                <span className="shrink-0 tabular-nums text-muted">{i.value} {unit}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-ink-700" aria-hidden><div className="h-full rounded-full bg-gold-400" style={{ width: `${(i.value / max) * 100}%` }} /></div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted">No data yet.</p>
      )}
    </section>
  );
}
