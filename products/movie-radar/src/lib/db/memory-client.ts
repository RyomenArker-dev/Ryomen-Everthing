/**
 * In-memory implementation of the subset of the supabase-js query builder
 * that Movie Radar uses. Powers demo mode and unit tests so the same
 * repository code runs against Supabase in production and memory locally.
 *
 * It does NOT implement Row Level Security; repository functions always
 * filter by user id explicitly, and RLS is tested separately against
 * PostgreSQL (scripts/test-rls.mjs).
 */
import { randomUUID } from "node:crypto";

type Row = Record<string, unknown>;
type Filter = (row: Row) => boolean;

export interface QueryResult<T = Row[]> {
  data: T | null;
  error: { message: string; code?: string } | null;
  count: number | null;
}

export interface TableSpec {
  /** Columns that together must be unique (each entry is one constraint). */
  unique?: string[][];
  /** Primary key columns when the table has no `id` column. */
  primaryKey?: string[];
  /** Default values applied on insert. */
  defaults?: () => Row;
}

const TIMESTAMPED = new Set([
  "cities", "profiles", "movies", "cinemas", "cinema_owners", "booking_sources", "showtimes",
  "user_preferences", "followed_movies", "notification_preferences", "notification_queue", "campaigns",
]);

export class MemoryDatabase {
  tables = new Map<string, Row[]>();
  constructor(public specs: Record<string, TableSpec> = {}) {}

  table(name: string): Row[] {
    if (!this.tables.has(name)) this.tables.set(name, []);
    return this.tables.get(name)!;
  }

  from(name: string) {
    return new MemoryQuery(this, name);
  }

  keyColumns(name: string): string[][] {
    const spec = this.specs[name] ?? {};
    const keys = [...(spec.unique ?? [])];
    keys.push(spec.primaryKey ?? ["id"]);
    return keys;
  }
}

function clone<T>(value: T): T {
  return value === undefined ? value : structuredClone(value);
}

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b));
}

function likeToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
  return new RegExp(`^${escaped}$`, "i");
}

type Mode = "select" | "insert" | "upsert" | "update" | "delete";

export class MemoryQuery implements PromiseLike<QueryResult<unknown>> {
  private filters: Filter[] = [];
  private orders: { column: string; ascending: boolean }[] = [];
  private limitN: number | null = null;
  private rangeFrom: number | null = null;
  private rangeTo: number | null = null;
  private mode: Mode = "select";
  private payload: Row[] = [];
  private patch: Row = {};
  private returning = false;
  private singleMode: "one" | "maybe" | null = null;
  private countMode = false;
  private headOnly = false;
  private onConflict: string[] | null = null;
  private ignoreDuplicates = false;

  constructor(private db: MemoryDatabase, private name: string) {}

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- column projection is ignored in memory
  select(_columns = "*", options: { count?: "exact"; head?: boolean } = {}) {
    if (this.mode === "select") {
      this.countMode = options.count === "exact";
      this.headOnly = Boolean(options.head);
    } else {
      this.returning = true;
    }
    return this;
  }
  insert(rows: Row | Row[]) {
    this.mode = "insert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }
  upsert(rows: Row | Row[], options: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.mode = "upsert";
    this.payload = Array.isArray(rows) ? rows : [rows];
    this.onConflict = options.onConflict ? options.onConflict.split(",").map((c) => c.trim()) : null;
    this.ignoreDuplicates = Boolean(options.ignoreDuplicates);
    return this;
  }
  update(values: Row) {
    this.mode = "update";
    this.patch = values;
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }

  eq(column: string, value: unknown) { this.filters.push((r) => r[column] === value); return this; }
  neq(column: string, value: unknown) { this.filters.push((r) => r[column] !== value); return this; }
  gt(column: string, value: unknown) { this.filters.push((r) => compare(r[column], value) > 0 && r[column] != null); return this; }
  gte(column: string, value: unknown) { this.filters.push((r) => compare(r[column], value) >= 0 && r[column] != null); return this; }
  lt(column: string, value: unknown) { this.filters.push((r) => compare(r[column], value) < 0 && r[column] != null); return this; }
  lte(column: string, value: unknown) { this.filters.push((r) => compare(r[column], value) <= 0 && r[column] != null); return this; }
  in(column: string, values: readonly unknown[]) { this.filters.push((r) => values.includes(r[column])); return this; }
  is(column: string, value: null | boolean) { this.filters.push((r) => (r[column] ?? null) === value); return this; }
  not(column: string, op: "is", value: null) {
    if (op === "is") this.filters.push((r) => (r[column] ?? null) !== value);
    return this;
  }
  ilike(column: string, pattern: string) {
    const re = likeToRegex(pattern);
    this.filters.push((r) => typeof r[column] === "string" && re.test(r[column] as string));
    return this;
  }
  contains(column: string, values: unknown[]) {
    this.filters.push((r) => Array.isArray(r[column]) && values.every((v) => (r[column] as unknown[]).includes(v)));
    return this;
  }
  order(column: string, options: { ascending?: boolean } = {}) {
    this.orders.push({ column, ascending: options.ascending ?? true });
    return this;
  }
  limit(n: number) { this.limitN = n; return this; }
  range(from: number, to: number) { this.rangeFrom = from; this.rangeTo = to; return this; }
  maybeSingle() { this.singleMode = "maybe"; return this; }
  single() { this.singleMode = "one"; return this; }

  private matches(row: Row) {
    return this.filters.every((f) => f(row));
  }

  private conflictKey(): string[][] {
    return this.onConflict ? [this.onConflict] : this.db.keyColumns(this.name);
  }

  private findConflict(rows: Row[], candidate: Row, keys: string[][]): Row | undefined {
    for (const key of keys) {
      if (key.some((c) => candidate[c] === undefined)) continue;
      const hit = rows.find((r) => key.every((c) => (r[c] ?? null) === (candidate[c] ?? null)));
      if (hit) return hit;
    }
    return undefined;
  }

  private withDefaults(row: Row): Row {
    const spec = this.db.specs[this.name] ?? {};
    const now = new Date().toISOString();
    const base: Row = {};
    if (!spec.primaryKey) base.id = randomUUID();
    base.created_at = now;
    if (TIMESTAMPED.has(this.name)) base.updated_at = now;
    return { ...base, ...(spec.defaults?.() ?? {}), ...clone(row) };
  }

  private execute(): QueryResult<unknown> {
    const rows = this.db.table(this.name);
    let affected: Row[] = [];

    if (this.mode === "insert" || this.mode === "upsert") {
      for (const raw of this.payload) {
        const candidate = this.withDefaults(raw);
        const keys = this.mode === "upsert" ? this.conflictKey() : this.db.keyColumns(this.name);
        const existing = this.findConflict(rows, candidate, keys);
        if (existing) {
          if (this.mode === "insert") {
            return { data: null, error: { message: `duplicate key value violates unique constraint on ${this.name}`, code: "23505" }, count: null };
          }
          if (this.ignoreDuplicates) continue;
          const update = clone(raw);
          delete update.id;
          Object.assign(existing, update);
          if (TIMESTAMPED.has(this.name)) existing.updated_at = new Date().toISOString();
          affected.push(existing);
        } else {
          rows.push(candidate);
          affected.push(candidate);
        }
      }
    } else if (this.mode === "update") {
      affected = rows.filter((r) => this.matches(r));
      for (const r of affected) {
        Object.assign(r, clone(this.patch));
        if (TIMESTAMPED.has(this.name)) r.updated_at = new Date().toISOString();
      }
    } else if (this.mode === "delete") {
      affected = rows.filter((r) => this.matches(r));
      this.db.tables.set(this.name, rows.filter((r) => !affected.includes(r)));
    } else {
      affected = rows.filter((r) => this.matches(r));
    }

    if (this.mode !== "select" && !this.returning) {
      return { data: null, error: null, count: null };
    }

    let result = [...affected];
    if (this.orders.length > 0) {
      result.sort((a, b) => {
        for (const { column, ascending } of this.orders) {
          const c = compare(a[column], b[column]);
          if (c !== 0) return ascending ? c : -c;
        }
        return 0;
      });
    }
    const total = result.length;
    if (this.rangeFrom !== null && this.rangeTo !== null) result = result.slice(this.rangeFrom, this.rangeTo + 1);
    if (this.limitN !== null) result = result.slice(0, this.limitN);

    const data = result.map((r) => clone(r));
    if (this.singleMode) {
      if (data.length === 0) {
        return this.singleMode === "maybe"
          ? { data: null, error: null, count: null }
          : { data: null, error: { message: "No rows found", code: "PGRST116" }, count: null };
      }
      return { data: data[0], error: null, count: null };
    }
    return { data: this.headOnly ? null : data, error: null, count: this.countMode ? total : null };
  }

  then<TResult1 = QueryResult<unknown>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<unknown>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve().then(() => this.execute()).then(onfulfilled, onrejected);
  }
}

/** Table specs mirroring the unique constraints in supabase/migrations. */
export const MOVIE_RADAR_TABLES: Record<string, TableSpec> = {
  cities: { unique: [["slug"]] },
  profiles: {},
  admin_roles: { primaryKey: ["user_id", "role"] },
  genres: {},
  movies: { unique: [["tmdb_id"]] },
  movie_genres: { primaryKey: ["movie_id", "genre_id"] },
  cinemas: { unique: [["slug"]] },
  cinema_owners: { unique: [["user_id", "cinema_id"]] },
  booking_sources: {},
  showtimes: { unique: [["cinema_id", "movie_id", "show_date", "show_time", "screen_name"]] },
  ticket_availability_events: { unique: [["idempotency_key"]] },
  user_preferences: { primaryKey: ["user_id"] },
  preferred_languages: { primaryKey: ["user_id", "language_code"] },
  preferred_actors: { primaryKey: ["user_id", "tmdb_person_id"] },
  preferred_directors: { primaryKey: ["user_id", "tmdb_person_id"] },
  preferred_cinemas: { primaryKey: ["user_id", "cinema_id"] },
  watchlists: { unique: [["user_id", "movie_id"]] },
  followed_movies: { unique: [["user_id", "movie_id"]] },
  followed_cinemas: { unique: [["user_id", "cinema_id"]] },
  notification_preferences: { primaryKey: ["user_id"] },
  notification_queue: { unique: [["idempotency_key"]] },
};
