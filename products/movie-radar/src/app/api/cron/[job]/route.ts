import type { NextRequest } from "next/server";
import { env, isDemoMode } from "@/lib/env";
import { getServiceDb, isDbAvailable } from "@/lib/db";
import { safeEqual } from "@/lib/security/crypto";
import { JOBS, runJob, type JobName } from "@/lib/jobs";
import { json } from "@/lib/http";
import { reportError } from "@/lib/ops";

export const maxDuration = 60;

/**
 * Scheduled jobs. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`.
 * Without CRON_SECRET the endpoint is disabled (except in local demo mode).
 */
async function handle(req: NextRequest, { params }: { params: Promise<{ job: string }> }) {
  const { job } = await params;
  if (!JOBS.includes(job as JobName)) return json({ error: "unknown_job" }, 404);
  const secret = env().CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (secret ? !safeEqual(auth, `Bearer ${secret}`) : !(isDemoMode() && process.env.NODE_ENV !== "production")) {
    return json({ error: "unauthorized" }, 401);
  }
  if (!isDbAvailable()) return json({ error: "not_configured" }, 503);
  try {
    const result = await runJob(getServiceDb(), job as JobName);
    return json({ ok: true, job, result });
  } catch (error) {
    await reportError(null, `cron.${job}`, error);
    return json({ ok: false, job, error: "job_failed" }, 500);
  }
}

export const GET = handle;
export const POST = handle;
