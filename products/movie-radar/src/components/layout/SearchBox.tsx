"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { cn } from "@/components/ui/cn";

interface Suggestion {
  tmdbId: number;
  title: string;
  year: string | null;
  language: string | null;
}

/** Search with debounced suggestions (server-side TMDB proxy at /api/search). */
export function SearchBox({ className, autoFocus }: { className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        const data = res.ok ? ((await res.json()) as { items: Suggestion[] }) : { items: [] };
        setItems(data.items.slice(0, 6));
        setOpen(true);
        setActive(-1);
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (active >= 0 && items[active]) router.push(`/movie/${items[active].tmdbId}`);
    else if (q.trim()) router.push(`/discover?q=${encodeURIComponent(q.trim())}`);
    setOpen(false);
  }

  return (
    <div ref={box} className={cn("relative", className)}>
      <form role="search" onSubmit={submit}>
        <label htmlFor={`${listId}-input`} className="sr-only">Search movies</label>
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          id={`${listId}-input`}
          type="search"
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            if (e.target.value.trim().length < 2) {
              setItems([]);
              setOpen(false);
            }
          }}
          onFocus={() => items.length && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Search movies…"
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          className="h-10 w-full rounded-full bg-white/[0.06] pl-10 pr-4 text-sm text-text placeholder:text-subtle ring-1 ring-inset ring-line focus:outline-none focus:ring-2 focus:ring-gold-400"
        />
        {loading && <span className="absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-gold-400 border-r-transparent" aria-hidden />}
      </form>
      {open && (
        <ul id={listId} role="listbox" className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-2xl border border-line-strong bg-ink-800/98 p-1.5 shadow-2xl backdrop-blur">
          {items.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted">No matches. Press Enter to search the catalogue.</li>
          ) : (
            items.map((s, i) => (
              <li key={s.tmdbId} id={`${listId}-${i}`} role="option" aria-selected={i === active}>
                <Link href={`/movie/${s.tmdbId}`} onClick={() => setOpen(false)} className={cn("flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm", i === active ? "bg-white/[0.08]" : "hover:bg-white/[0.05]")}>
                  <span className="truncate font-semibold text-text">{s.title}</span>
                  <span className="shrink-0 text-xs text-muted">{[s.year, s.language?.toUpperCase()].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
