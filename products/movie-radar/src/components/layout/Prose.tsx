import type { ReactNode } from "react";

export function ProsePage({ eyebrow, title, updated, children }: { eyebrow: string; title: string; updated?: string; children: ReactNode }) {
  return (
    <article className="container-page max-w-3xl py-12">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">{title}</h1>
      {updated && <p className="mt-2 text-sm text-subtle">Last updated {updated}</p>}
      <div className="prose-mr mt-8 space-y-5 text-[15px] leading-7 text-muted [&_a]:text-gold-300 [&_a]:underline [&_h2]:mt-10 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-text [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-text">{children}</div>
    </article>
  );
}

export function ContactLine({ email }: { email?: string }) {
  return email ? <a href={`mailto:${email}`}>{email}</a> : <span className="rounded bg-warning/15 px-1.5 text-warning">Contact email not configured (set CONTACT_EMAIL before launch)</span>;
}
