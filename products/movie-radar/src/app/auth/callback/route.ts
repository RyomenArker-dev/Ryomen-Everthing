import { NextResponse, type NextRequest } from "next/server";
import { features } from "@/lib/env";
import { createUserClient } from "@/lib/db/supabase";
import { safeNextPath } from "@/lib/security/sanitize";

/** OAuth (Google) and email-link (PKCE) callback: exchange the code for a session. */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const next = safeNextPath(req.nextUrl.searchParams.get("next"), "/dashboard");
  if (code && features.supabase()) {
    const supabase = await createUserClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, req.nextUrl.origin));
  }
  return NextResponse.redirect(new URL("/login?error=auth_callback", req.nextUrl.origin));
}
