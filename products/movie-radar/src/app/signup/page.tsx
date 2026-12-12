import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/forms/AuthShell";
import { SignUpForm } from "@/components/forms/AuthForms";
import { Button } from "@/components/ui/Button";
import { googleSignInAction } from "@/features/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { features } from "@/lib/env";
import { safeNextPath } from "@/lib/security/sanitize";

export const metadata: Metadata = { title: "Create your account", description: "Join Movie Radar for personalised recommendations and verified ticket alerts in Visakhapatnam." };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNextPath((await searchParams).next, "/dna");
  if (await getCurrentUser()) redirect(next);
  return (
    <AuthShell title="Join Movie Radar" subtitle="Free account. Personal picks. Verified ticket alerts." footer={<>Already have an account? <Link href={`/login?next=${encodeURIComponent(next)}`} className="font-semibold text-gold-300 hover:underline">Sign in</Link></>}>
      {features.googleAuth() && features.supabase() && (
        <>
          <form action={googleSignInAction}>
            <input type="hidden" name="next" value={next} />
            <Button type="submit" variant="secondary" className="w-full" size="lg">Sign up with Google</Button>
          </form>
          <div className="my-5 flex items-center gap-3 text-xs text-subtle"><span className="h-px flex-1 bg-line" />or<span className="h-px flex-1 bg-line" /></div>
        </>
      )}
      <SignUpForm next={next} />
    </AuthShell>
  );
}
