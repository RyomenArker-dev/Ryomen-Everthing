"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Checkbox, ChoiceChip, Input } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/components/ui/cn";
import { saveMovieDnaAction } from "@/features/user/actions";
import { GENRES, INTERESTS, LANGUAGES } from "@/lib/constants";

interface Person { tmdbId: number; name: string }
export interface DnaState {
  genreIds: number[];
  languages: string[];
  actors: Person[];
  directors: Person[];
  cinemaIds: string[];
  interests: string[];
  allowInteractionSignals: boolean;
}

const STEPS = ["Languages", "Genres", "Interests", "People", "Cinemas", "Privacy"] as const;

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function PeoplePicker({ kind, selected, onChange }: { kind: "actor" | "director"; selected: Person[]; onChange: (p: Person[]) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<(Person & { knownFor: string | null })[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await fetch(`/api/people?kind=${kind}&q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        setResults(r.ok ? (await r.json()).items : []);
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, kind]);
  const label = kind === "actor" ? "Favourite actors" : "Favourite directors";
  return (
    <div>
      <label htmlFor={`${kind}-search`} className="text-sm font-semibold">{label}</label>
      <Input id={`${kind}-search`} className="mt-2" value={q} onChange={(e) => { setQ(e.target.value); if (e.target.value.trim().length < 2) setResults([]); }} placeholder={`Search ${kind}s by name…`} autoComplete="off" />
      {loading && <p className="mt-2 text-xs text-muted">Searching…</p>}
      {results.length > 0 && (
        <ul className="mt-2 max-h-56 overflow-y-auto rounded-2xl bg-ink-850 p-1 ring-1 ring-line" aria-label={`${kind} results`}>
          {results.map((p) => {
            const chosen = selected.some((s) => s.tmdbId === p.tmdbId);
            return (
              <li key={p.tmdbId}>
                <button type="button" disabled={chosen || selected.length >= 20} onClick={() => { onChange([...selected, { tmdbId: p.tmdbId, name: p.name }]); setQ(""); setResults([]); }} className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-white/[0.06] disabled:opacity-50">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-xs text-muted">{chosen ? "Added" : p.knownFor ?? ""}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {selected.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label={`Selected ${kind}s`}>
          {selected.map((p) => (
            <li key={p.tmdbId}>
              <button type="button" onClick={() => onChange(selected.filter((s) => s.tmdbId !== p.tmdbId))} className="rounded-full bg-gold-400/15 px-3 py-1.5 text-sm font-semibold text-gold-200 ring-1 ring-gold-400/50 hover:bg-gold-400/25" aria-label={`Remove ${p.name}`}>
                {p.name} ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MovieDnaWizard({ initial, cinemas, firstTime }: { initial: DnaState; cinemas: { id: string; name: string; locality: string | null }[]; firstTime: boolean }) {
  const [dna, setDna] = useState(initial);
  const [step, setStep] = useState(0);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const set = <K extends keyof DnaState>(k: K, v: DnaState[K]) => setDna((d) => ({ ...d, [k]: v }));

  const save = () =>
    start(async () => {
      const r = await saveMovieDnaAction(dna);
      if (r.ok) {
        toast(r.message ?? "Saved");
        router.push(firstTime ? "/dashboard?welcome=1" : "/dashboard");
      } else toast(r.error, "error");
    });

  return (
    <div className="surface overflow-hidden">
      <ol className="flex overflow-x-auto border-b border-line" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s} className="flex-1">
            <button type="button" onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined} className={cn("w-full whitespace-nowrap px-4 py-3.5 text-sm font-semibold transition", i === step ? "bg-white/[0.05] text-gold-300 shadow-[inset_0_-2px_0_#e8b04b]" : "text-muted hover:text-text")}>
              <span className="mr-1.5 text-xs opacity-70">{i + 1}</span>{s}
            </button>
          </li>
        ))}
      </ol>
      <div className="min-h-[22rem] p-5 sm:p-8">
        {step === 0 && (
          <fieldset>
            <legend className="text-2xl font-semibold">Which languages do you watch?</legend>
            <p className="mt-1 text-sm text-muted">Pick any. This shapes recommendations and alerts.</p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {LANGUAGES.map((l) => <ChoiceChip key={l.code} label={l.name} sub={l.native} checked={dna.languages.includes(l.code)} onChange={() => set("languages", toggle(dna.languages, l.code))} />)}
            </div>
          </fieldset>
        )}
        {step === 1 && (
          <fieldset>
            <legend className="text-2xl font-semibold">Favourite genres</legend>
            <p className="mt-1 text-sm text-muted">Choose as many as you like.</p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {GENRES.map((g) => <ChoiceChip key={g.id} label={g.name} checked={dna.genreIds.includes(g.id)} onChange={() => set("genreIds", toggle(dna.genreIds, g.id))} />)}
            </div>
          </fieldset>
        )}
        {step === 2 && (
          <fieldset>
            <legend className="text-2xl font-semibold">What kind of movie night is yours?</legend>
            <p className="mt-1 text-sm text-muted">Interests fine-tune the &quot;why&quot; behind each pick.</p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              {INTERESTS.map((i) => <ChoiceChip key={i} label={i} checked={dna.interests.includes(i)} onChange={() => set("interests", toggle(dna.interests, i))} />)}
            </div>
          </fieldset>
        )}
        {step === 3 && (
          <div className="grid gap-8 md:grid-cols-2">
            <div className="md:col-span-2">
              <h2 className="text-2xl font-semibold">Actors and directors you follow</h2>
              <p className="mt-1 text-sm text-muted">We&apos;ll surface their new films first. Optional.</p>
            </div>
            <PeoplePicker kind="actor" selected={dna.actors} onChange={(p) => set("actors", p)} />
            <PeoplePicker kind="director" selected={dna.directors} onChange={(p) => set("directors", p)} />
          </div>
        )}
        {step === 4 && (
          <fieldset>
            <legend className="text-2xl font-semibold">Preferred cinemas</legend>
            <p className="mt-1 text-sm text-muted">If you pick any, booking alerts for followed movies only come from these cinemas. Leave empty to hear from every verified cinema in your city.</p>
            {cinemas.length === 0 ? (
              <p className="mt-6 text-sm text-muted">No verified cinemas yet — you&apos;ll hear from all cinemas as they join.</p>
            ) : (
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {cinemas.map((c) => <Checkbox key={c.id} label={c.name} description={c.locality ?? undefined} checked={dna.cinemaIds.includes(c.id)} onChange={() => set("cinemaIds", toggle(dna.cinemaIds, c.id))} />)}
              </div>
            )}
          </fieldset>
        )}
        {step === 5 && (
          <div className="max-w-2xl">
            <h2 className="text-2xl font-semibold">Your data, your choice</h2>
            <p className="mt-1 text-sm text-muted">Movie DNA uses only what you tell us. You can also let us learn from what you save.</p>
            <div className="mt-6 space-y-5">
              <Checkbox
                label="Use my watchlist and follows to improve recommendations"
                description="Optional. We use the genres of movies you save and find similar titles. We never track browsing outside Movie Radar."
                checked={dna.allowInteractionSignals}
                onChange={(e) => set("allowInteractionSignals", e.target.checked)}
              />
              <div className="rounded-2xl bg-white/[0.03] p-4 text-sm text-muted ring-1 ring-inset ring-line">
                Ticket alerts are set per movie. Choose WhatsApp or email in <Link href="/dashboard/notifications" className="font-semibold text-gold-300 underline">notification settings</Link> — nothing is sent without your consent.
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-line p-4 sm:px-8">
        <Button type="button" variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>← Back</Button>
        <p className="hidden text-xs text-muted sm:block">{dna.languages.length} languages · {dna.genreIds.length} genres · {dna.actors.length + dna.directors.length} people</p>
        {step < STEPS.length - 1 ? (
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={save} loading={pending}>Save</Button>
            <Button type="button" onClick={() => setStep((s) => s + 1)}>Next →</Button>
          </div>
        ) : (
          <Button type="button" onClick={save} loading={pending}>Save my Movie DNA</Button>
        )}
      </div>
    </div>
  );
}
