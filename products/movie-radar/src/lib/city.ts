import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { getDb, isDbAvailable } from "@/lib/db";
import { getCity, listActiveCities } from "@/lib/db/repo/cities";
import type { CityRow } from "@/types/db";
import { DEFAULT_CITY_SLUG } from "@/lib/constants";

export const CITY_COOKIE = "mr_city";

const FALLBACK: CityRow = { id: "", slug: DEFAULT_CITY_SLUG, name: "Visakhapatnam", state: "Andhra Pradesh", timezone: "Asia/Kolkata", primary_language: "te", is_active: true };

/** The city the visitor is browsing (cookie), defaulting to Visakhapatnam. */
export const getActiveCity = cache(async (): Promise<CityRow> => {
  if (!isDbAvailable()) return FALLBACK;
  const slug = (await cookies()).get(CITY_COOKIE)?.value ?? DEFAULT_CITY_SLUG;
  const { service } = await getDb();
  return (await getCity(service, slug)) ?? FALLBACK;
});

export const getActiveCities = cache(async (): Promise<CityRow[]> => {
  if (!isDbAvailable()) return [FALLBACK];
  const { service } = await getDb();
  return listActiveCities(service);
});
