import { json } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Liveness probe. Integration status is shown to admins at /admin/health. */
export function GET() {
  return json({ ok: true, time: new Date().toISOString() });
}
