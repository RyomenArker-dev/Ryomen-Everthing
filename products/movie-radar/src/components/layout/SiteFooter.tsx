import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { TAGLINE } from "@/lib/constants";

export function SiteFooter() {
  const year = new Date().getFullYear();
  const cols = [
    { title: "Explore", links: [["Discover", "/discover"], ["Upcoming releases", "/upcoming"], ["Cinemas in Visakhapatnam", "/cinemas"], ["My Movie DNA", "/dna"]] },
    { title: "Account", links: [["Dashboard", "/dashboard"], ["Watchlist & alerts", "/watchlist"], ["Notification settings", "/dashboard/notifications"], ["Sign up", "/signup"]] },
    { title: "Partners", links: [["Cinema owner portal", "/owner"], ["How availability works", "/about#availability"], ["About Movie Radar", "/about"]] },
    { title: "Legal", links: [["Privacy policy", "/privacy"], ["Terms of use", "/terms"], ["Manage emails", "/dashboard/notifications"]] },
  ];
  return (
    <footer className="mt-24 border-t border-line bg-ink-950/60 pb-28 lg:pb-10">
      <div className="container-page grid gap-10 py-12 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-muted">{TAGLINE} Personalised discovery and verified ticket alerts, launching in Visakhapatnam.</p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h2 className="font-sans text-xs font-bold uppercase tracking-[0.16em] text-subtle">{c.title}</h2>
            <ul className="mt-4 space-y-2.5">
              {c.links.map(([label, href]) => (
                <li key={href + label}><Link href={href} className="text-sm text-muted hover:text-text">{label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="container-page flex flex-col gap-3 border-t border-line pt-6 text-xs text-subtle sm:flex-row sm:items-center sm:justify-between">
        <p>© {year} Movie Radar. Prices and bookings are handled by cinemas and their booking partners.</p>
        <p className="flex items-center gap-2">
          <a href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 hover:text-muted">
            <span className="rounded bg-gradient-to-r from-[#90cea1] to-[#01b4e4] px-1.5 py-0.5 font-bold text-ink-950">TMDB</span>
          </a>
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </footer>
  );
}
