import { requireUser } from "@/lib/auth/session";

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  await requireUser("/owner");
  return <div className="container-page py-8">{children}</div>;
}
