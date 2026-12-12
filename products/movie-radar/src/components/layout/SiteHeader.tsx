import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { LinkButton } from "@/components/ui/Button";
import { getCurrentUser, isAdmin } from "@/lib/auth/session";
import { getActiveCity } from "@/lib/city";
import { DesktopNav } from "./NavLinks";
import { SearchBox } from "./SearchBox";
import { UserMenu } from "./UserMenu";

export async function SiteHeader() {
  const [user, city] = await Promise.all([getCurrentUser(), getActiveCity()]);
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink-900/75 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center gap-3 sm:gap-5">
        <Link href="/" className="shrink-0 rounded-lg" aria-label="Movie Radar home">
          <span className="hidden sm:block"><Logo /></span>
          <span className="block sm:hidden"><Logo compact /></span>
        </Link>
        <DesktopNav />
        <SearchBox className="min-w-0 flex-1 lg:max-w-xs lg:ml-auto" />
        <span className="hidden items-center gap-1.5 rounded-full bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-muted ring-1 ring-inset ring-line md:inline-flex" title="More cities coming soon">
          <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden />
          {city.name}
        </span>
        {user ? (
          <UserMenu name={user.displayName ?? ""} email={user.email} isAdmin={isAdmin(user)} isOwner={user.ownedCinemaIds.length > 0} />
        ) : (
          <div className="flex shrink-0 items-center gap-1.5">
            <LinkButton href="/login" variant="ghost" size="sm" className="max-sm:hidden">Sign in</LinkButton>
            <LinkButton href="/signup" size="sm">Join</LinkButton>
          </div>
        )}
      </div>
    </header>
  );
}
