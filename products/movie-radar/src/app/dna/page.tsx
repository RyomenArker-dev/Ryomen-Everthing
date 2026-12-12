import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/Card";
import { MovieDnaWizard } from "@/components/dna/MovieDnaWizard";
import { requireUser } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { getMovieDna } from "@/lib/db/repo/user";
import { listCinemas } from "@/lib/db/repo/cinemas";
import { getActiveCity } from "@/lib/city";

export const metadata: Metadata = { title: "My Movie DNA", robots: { index: false } };

export default async function DnaPage() {
  const user = await requireUser("/dna");
  const { user: db, service } = await getDb();
  const [dna, city] = await Promise.all([getMovieDna(db, user.id), getActiveCity()]);
  const cinemas = await listCinemas(service, city.id);
  return (
    <div className="container-page max-w-5xl">
      <PageHeader eyebrow="Movie DNA" title={dna.onboardingCompleted ? "Edit your Movie DNA" : "Let's build your Movie DNA"} description="Tell us what you love. Every recommendation will explain which part of your DNA it matches." />
      <MovieDnaWizard
        firstTime={!dna.onboardingCompleted}
        initial={{ genreIds: dna.genreIds, languages: dna.languages, actors: dna.actors, directors: dna.directors, cinemaIds: dna.cinemaIds, interests: dna.interests, allowInteractionSignals: dna.allowInteractionSignals }}
        cinemas={cinemas.map((c) => ({ id: c.id, name: c.name, locality: c.locality }))}
      />
    </div>
  );
}
