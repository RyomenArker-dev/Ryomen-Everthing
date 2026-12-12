"use client";

import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/Form";

interface Hit { tmdbId: number; title: string; year: string | null }

/** Search TMDB (server-side proxy) and pick a movie; submits `tmdbId`. */
export function MoviePicker({ name = "tmdbId", defaultValue, invalid }: { name?: string; defaultValue?: Hit; invalid?: boolean }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [picked, setPicked] = useState<Hit | null>(defaultValue ?? null);
  const listId = useId();
  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        const j = (await r.json()) as { items: Hit[] };
        setHits(j.items ?? []);
      } catch {
        /* aborted */
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  return (
    <div className="relative">
      <input type="hidden" name={name} value={picked?.tmdbId ?? ""} />
      {picked ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-ink-850 px-3 py-2.5 text-sm">
          <span className="font-semibold">{picked.title}{picked.year && <span className="text-muted"> ({picked.year})</span>}</span>
          <button type="button" className="text-xs font-semibold text-gold-300 hover:underline" onClick={() => setPicked(null)}>Change</button>
        </div>
      ) : (
        <>
          <Input role="combobox" aria-expanded={hits.length > 0 && q.length >= 2} aria-controls={listId} aria-autocomplete="list" placeholder="Search movie title…" value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setHits([]); }} invalid={invalid} />
          {hits.length > 0 && q.trim().length >= 2 && (
            <ul id={listId} role="listbox" className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-line bg-ink-800 py-1 shadow-xl">
              {hits.map((h) => (
                <li key={h.tmdbId} role="option" aria-selected={false}>
                  <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-ink-700" onClick={() => { setPicked(h); setQ(""); setHits([]); }}>
                    {h.title}{h.year && <span className="text-muted"> ({h.year})</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
