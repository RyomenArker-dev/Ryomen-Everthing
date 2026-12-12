"use client";

import { useState } from "react";

/** Click-to-load trailer: no YouTube requests (or cookies) until the user asks. */
export function Trailer({ youtubeKey, title }: { youtubeKey: string; title: string }) {
  const [play, setPlay] = useState(false);
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-ink-800 ring-1 ring-line">
      {play ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${youtubeKey}?autoplay=1&rel=0`}
          title={`${title} trailer`}
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      ) : (
        <button type="button" onClick={() => setPlay(true)} className="group absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(60%_80%_at_50%_40%,rgba(232,176,75,0.18),transparent)]">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-gold-400 text-ink-950 shadow-glow transition group-hover:scale-105" aria-hidden>▶</span>
          <span className="text-sm font-semibold text-text">Play trailer</span>
          <span className="text-xs text-muted">Loads from YouTube when you press play</span>
        </button>
      )}
    </div>
  );
}
