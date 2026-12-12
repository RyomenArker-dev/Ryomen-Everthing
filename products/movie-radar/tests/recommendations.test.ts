import { describe, expect, it } from "vitest";
import { recommend, explain, isColdStart, type Candidate, type TasteProfile } from "@/lib/recommendations/engine";
import type { MovieSummary } from "@/types/movie";

const base: TasteProfile = { genreIds: [], languages: [], actors: [], directors: [], interests: [], watchlistGenreIds: [], excludeTmdbIds: [] };
function movie(id: number, over: Partial<MovieSummary> = {}): MovieSummary {
  return { tmdbId: id, title: `M${id}`, originalTitle: null, overview: "", releaseDate: "2026-12-01", posterPath: null, backdropPath: null, genreIds: [], originalLanguage: "en", popularity: 10, voteAverage: null, voteCount: 0, ...over };
}
const c = (m: MovieSummary, origins: Candidate["origins"] = [{ type: "trending" }]): Candidate => ({ movie: m, origins });

describe("Movie DNA engine", () => {
  it("ranks a Telugu thriller first for a Telugu-thriller fan and explains why", () => {
    const profile = { ...base, genreIds: [53, 9648], languages: ["te"], interests: ["Psychological mysteries"] };
    const recs = recommend(
      [c(movie(1, { originalLanguage: "hi", genreIds: [35], popularity: 100 })), c(movie(2, { originalLanguage: "te", genreIds: [53, 9648], popularity: 20 }))],
      profile,
      { today: "2026-12-12" },
    );
    expect(recs[0].movie.tmdbId).toBe(2);
    expect(recs[0].explanation).toBe("Recommended because you like Telugu thrillers and mysteries and you're into psychological mysteries.");
  });

  it("boosts favourite actors and directors with a named reason", () => {
    const profile = { ...base, actors: [{ tmdbId: 7, name: "Asha Kiran" }] };
    const recs = recommend([c(movie(1, { popularity: 90 })), c(movie(2, { popularity: 5 }), [{ type: "actor", person: { tmdbId: 7, name: "Asha Kiran" } }])], profile, { today: "2026-12-12" });
    expect(recs[0].movie.tmdbId).toBe(2);
    expect(recs[0].reasons[0]).toContain("Asha Kiran");
  });

  it("excludes movies already on the watchlist and merges duplicate candidates", () => {
    const recs = recommend([c(movie(1)), c(movie(1), [{ type: "popular_language", language: "te" }]), c(movie(2))], { ...base, excludeTmdbIds: [2] });
    expect(recs.map((r) => r.movie.tmdbId)).toEqual([1]);
  });

  it("still produces useful, honest reasons for a brand-new user (cold start)", () => {
    expect(isColdStart(base)).toBe(true);
    const recs = recommend([c(movie(1, { popularity: 50 }), [{ type: "trending" }]), c(movie(2, { popularity: 10 }), [{ type: "popular_language", language: "te" }])], base, { today: "2026-12-12" });
    expect(recs).toHaveLength(2);
    expect(recs[0].explanation).toMatch(/^Recommended because it's (trending|a popular)/);
  });

  it("is deterministic", () => {
    const cands = [1, 2, 3, 4].map((i) => c(movie(i, { popularity: 10 })));
    expect(recommend(cands, base, { today: "2026-12-12" }).map((r) => r.movie.tmdbId)).toEqual(recommend(cands, base, { today: "2026-12-12" }).map((r) => r.movie.tmdbId));
  });

  it("limits long runs of a single language", () => {
    const cands = [1, 2, 3, 4, 5].map((i) => c(movie(i, { originalLanguage: "te", popularity: 100 - i }))).concat([c(movie(9, { originalLanguage: "hi", popularity: 1 }))]);
    const langs = recommend(cands, base, { today: "2026-12-12" }).map((r) => r.movie.originalLanguage);
    expect(langs.slice(0, 4)).toContain("hi");
  });

  it("explains an empty reason list without inventing behaviour", () => {
    expect(explain([])).toBe("Popular with movie fans right now.");
  });
});
