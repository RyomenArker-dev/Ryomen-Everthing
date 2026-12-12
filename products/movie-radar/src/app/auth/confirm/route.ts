import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { features } from "@/lib/env";
import { createUserClient } from "@/lib/db/supabase";
import { safeNextPath } from "@/lib/security/sanitize";

const TYPES: EmailOtpType[] = ["signup", "email", "recovery", "invite", "magiclink", "email_change"];

/** Email verification / recovery links using token_hash (see docs/INTEGRATIONS.md, Supabase email templates). */
export async function GET(req: NextRequest) {
  const tokenHash = req.nextUrl.searchParams.get("token_hash");
  const type = req.nextUrl.searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(req.nextUrl.searchParams.get("next"), type === "recovery" ? "/auth/update-password" : "/dna");
  if (tokenHash && type && TYPES.includes(type) && features.supabase()) {
    const supabase = await createUserClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, req.nextUrl.origin));
  }
  return NextResponse.redirect(new URL("/login?error=auth_callback", req.nextUrl.origin));
}
