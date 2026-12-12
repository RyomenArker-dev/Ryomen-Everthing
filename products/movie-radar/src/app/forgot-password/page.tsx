import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/forms/AuthShell";
import { ResetRequestForm } from "@/components/forms/AuthForms";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password" subtitle="We'll email you a secure link." footer={<Link href="/login" className="font-semibold text-gold-300 hover:underline">Back to sign in</Link>}>
      <ResetRequestForm />
    </AuthShell>
  );
}
