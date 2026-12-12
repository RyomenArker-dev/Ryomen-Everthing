/**
 * Minimal structural type shared by the Supabase client and the in-memory
 * demo client. Query results are mapped to typed domain objects in the
 * repository layer (src/lib/db/repo/*), so the builder itself stays loose.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Query = any;
export interface Db {
  from(table: string): Query;
}

export interface DbPair {
  /** Request-scoped client: Row Level Security applies as the signed-in user. */
  user: Db;
  /** Service-role client: bypasses RLS. Use only after an explicit permission check. */
  service: Db;
  demo: boolean;
}

export class DbError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
  }
}

/** Throws on a query error and returns data, so call sites stay small. */
export function must<T>(result: { data: T | null; error: { message: string; code?: string } | null }, context: string): T {
  if (result.error) throw new DbError(`${context}: ${result.error.message}`, result.error.code);
  return result.data as T;
}

export type QueryResult = { data: unknown; error: { message: string; code?: string } | null; count?: number | null };

/** Await a query and return its rows typed as T[] (throws on error). */
export async function rows<T>(query: PromiseLike<QueryResult>, context: string): Promise<T[]> {
  return (must(await query, context) as T[] | null) ?? [];
}
