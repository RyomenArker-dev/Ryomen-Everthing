import "server-only";
import { after } from "next/server";
import { getServiceDb } from "@/lib/db";
import { processQueue } from "./dispatcher";
import { dispatchDeps } from "./deps";
import { reportError } from "@/lib/ops";

async function dispatchNow() {
  const db = getServiceDb();
  try {
    await processQueue(db, dispatchDeps(), { batchSize: 25 });
  } catch (error) {
    await reportError(db, "dispatch-soon", error);
  }
}

/** Best-effort immediate dispatch after the response is sent; the cron job is the safety net. */
export function dispatchSoon() {
  try {
    after(dispatchNow);
  } catch {
    // Outside a request scope (scripts, tests): run in the background instead.
    void dispatchNow();
  }
}
