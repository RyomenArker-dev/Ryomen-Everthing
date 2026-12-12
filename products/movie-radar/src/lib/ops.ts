import "server-only";
import type { Db } from "@/lib/db/types";

/** Append an audit record for a sensitive admin/owner action. */
export async function audit(db: Db, actorId: string | null, action: string, entityType: string, entityId: string | null, details: Record<string, unknown> = {}) {
  await db.from("audit_logs").insert({ actor_id: actorId, action, entity_type: entityType, entity_id: entityId, details, created_at: new Date().toISOString() });
}

/** Record an operational error for the admin error monitor (no secrets or PII in `context`). */
export async function reportError(db: Db | null, scope: string, error: unknown, context: Record<string, unknown> = {}) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${scope}]`, message);
  try {
    await db?.from("error_events").insert({ scope, message: message.slice(0, 1000), context, created_at: new Date().toISOString() });
  } catch {
    // never let error reporting throw
  }
}

export async function recordJobRun<T>(db: Db, job: string, run: () => Promise<T>): Promise<T> {
  const started = new Date().toISOString();
  try {
    const result = await run();
    await db.from("job_runs").insert({ job, status: "ok", details: { result } as Record<string, unknown>, started_at: started, finished_at: new Date().toISOString() });
    return result;
  } catch (error) {
    await db.from("job_runs").insert({ job, status: "error", details: { error: (error as Error).message }, started_at: started, finished_at: new Date().toISOString() });
    await reportError(db, `job:${job}`, error);
    throw error;
  }
}
