import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/forms/AuthShell";
import { SignInForm } from "@/components/forms/AuthForms";
import { Notice } from "@/components/ui/States";
import { Button } from "@/components/ui/Button";
import { googleSignInAction } from "@/features/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { features, isDemoMode } from "@/lib/env";
import { safeNextPath } from "@/lib/security/sanitize";
import { DEMO_ACCOUNTS } from "@/lib/demo/store";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

const ERRORS: Record<string, string> = {
  suspended: "This account is suspended. Contact support.",
  google_unavailable: "Google sign-in isn't enabled.",
  google_failed: "Google sign-in failed. Please try again.",
  auth_callback: "That sign-in link is invalid or has expired.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNextPath(sp.next);
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to manage your alerts and Movie DNA." footer={<>New here? <Link href={`/signup?next=${encodeURIComponent(next)}`} className="font-semibold text-gold-300 hover:underline">Create an account</Link></>}>
      {sp.error && ERRORS[sp.error] && <Notice tone="danger" className="mb-4">{ERRORS[sp.error]}</Notice>}
      {isDemoMode() && (
        <Notice tone="warning" className="mb-5">
          <strong>Demo accounts:</strong> admin <code>{DEMO_ACCOUNTS.admin.email}</code> / <code>{DEMO_ACCOUNTS.admin.password}</code>; cinema owner <code>{DEMO_ACCOUNTS.owner.email}</code> / <code>{DEMO_ACCOUNTS.owner.password}</code>. Or sign up — accounts reset when the server restarts.
        </Notice>
      )}
      {features.googleAuth() && features.supabase() && (
        <>
          <form action={googleSignInAction}>
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="secondary" className="w-full" size="lg">Continue with Google</Button>
          </form>
          <div className="my-5 flex items-center gap-3 text-xs text-subtle"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
        </>
      )}
      <SignInForm next={next} />
    </AuthShell>
  );
}
