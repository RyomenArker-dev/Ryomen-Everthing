import type { Db } from "../types";
import { must } from "../types";
import type { CityRow } from "@/types/db";
import { DEFAULT_CITY_SLUG } from "@/lib/constants";

export async function listActiveCities(db: Db): Promise<CityRow[]> {
  return must(await db.from("cities").select("*").eq("is_active", true).order("name"), "cities") as CityRow[];
}

export async function getCity(db: Db, slug: string = DEFAULT_CITY_SLUG): Promise<CityRow | null> {
  const city = must(await db.from("cities").select("*").eq("slug", slug).eq("is_active", true).maybeSingle(), "city") as CityRow | null;
  if (city || slug === DEFAULT_CITY_SLUG) return city;
  return getCity(db, DEFAULT_CITY_SLUG);
}
