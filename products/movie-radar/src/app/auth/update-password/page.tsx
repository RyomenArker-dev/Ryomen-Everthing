import type { Metadata } from "next";
import { AuthShell } from "@/components/forms/AuthShell";
import { UpdatePasswordForm } from "@/components/forms/AuthForms";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false } };

export default async function UpdatePasswordPage() {
  await requireUser("/auth/update-password");
  return (
    <AuthShell title="Choose a new password">
      <UpdatePasswordForm />
    </AuthShell>
  );
}
