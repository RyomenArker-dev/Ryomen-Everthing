import "server-only";
import { cache } from "react";
import { features, isDemoMode } from "@/lib/env";
import type { DbPair } from "./types";
import { createServiceClient, createUserClient } from "./supabase";
import { demoDb } from "@/lib/demo/store";

export class NotConfiguredError extends Error {
  constructor() {
    super("The database is not configured. Set the Supabase variables in .env (see .env.example).");
  }
}

export function isDbAvailable(): boolean {
  return features.supabase() || isDemoMode();
}

/** Database clients for the current request. */
export const getDb = cache(async (): Promise<DbPair> => {
  if (features.supabase()) {
    return { user: await createUserClient(), service: createServiceClient(), demo: false };
  }
  if (isDemoMode()) {
    const db = demoDb();
    return { user: db, service: db, demo: true };
  }
  throw new NotConfiguredError();
});

/** Service-role client for jobs and webhooks (no request user). */
export function getServiceDb(): DbPair["service"] {
  if (features.supabase()) return createServiceClient();
  if (isDemoMode()) return demoDb();
  throw new NotConfiguredError();
}
