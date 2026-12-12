"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { signOutAction } from "@/features/auth/actions";

export function UserMenu({ name, email, isAdmin, isOwner }: { name: string; email: string; isAdmin: boolean; isOwner: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  const initial = (name || email).slice(0, 1).toUpperCase();
  const items = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/dna", label: "My Movie DNA" },
    { href: "/watchlist", label: "Watchlist & alerts" },
    { href: "/dashboard/notifications", label: "Notifications" },
    { href: "/dashboard/account", label: "Account" },
    ...(isOwner ? [{ href: "/owner", label: "Cinema owner portal" }] : [{ href: "/owner", label: "Own a cinema?" }]),
    ...(isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 font-display text-lg font-semibold text-ink-950 ring-2 ring-transparent transition hover:ring-gold-400/50">
        <span className="sr-only">Open account menu</span>
        <span aria-hidden>{initial}</span>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-2xl border border-line-strong bg-ink-800/98 p-1.5 shadow-2xl backdrop-blur">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold">{name || "Movie fan"}</p>
            <p className="truncate text-xs text-muted">{email}</p>
          </div>
          <div className="my-1 h-px bg-line" />
          {items.map((i) => (
            <Link key={i.href + i.label} role="menuitem" href={i.href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2 text-sm text-muted hover:bg-white/[0.06] hover:text-text">
              {i.label}
            </Link>
          ))}
          <div className="my-1 h-px bg-line" />
          <form action={signOutAction}>
            <button role="menuitem" type="submit" className="w-full rounded-xl px-3 py-2 text-left text-sm text-muted hover:bg-white/[0.06] hover:text-text">Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}
