import type { Metadata } from "next";
import { Badge } from "@/components/ui/Badge";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { ActionButton, ActionForm } from "@/components/manage/ActionControls";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { rows } from "@/lib/db/types";
import { cancelCampaignAction, createCampaignAction, queueCampaignAction } from "@/features/admin/actions";
import { GENRES, LANGUAGES, genreName, languageName } from "@/lib/constants";

export const metadata: Metadata = { title: "Campaigns · Admin", robots: { index: false } };

interface CampaignRow { id: string; name: string; subject: string; body: string; status: string; audience_language: string | null; audience_genre_id: number | null; queued_count: number; queued_at: string | null; created_at: string }

export default async function AdminCampaigns() {
  await requirePermission("campaigns.manage");
  const { service } = await getDb();
  const [campaigns, optedIn] = await Promise.all([
    rows<CampaignRow>(service.from("campaigns").select("*").order("created_at", { ascending: false }).limit(50), "campaigns"),
    service.from("notification_preferences").select("*", { count: "exact", head: true }).eq("marketing_opt_in", true).eq("email_enabled", true).then((r: { count: number | null }) => r.count ?? 0),
  ]);
  return (
    <div className="space-y-8">
      <Notice tone="info">Campaigns are email-only and go <strong>only</strong> to users who opted in to news and offers ({optedIn} right now) with a recorded consent. Every email includes an unsubscribe link. Queuing a campaign sends real email when Resend is configured — double-check the content first.</Notice>
      <ul className="space-y-4">
        {campaigns.map((c) => (
          <li key={c.id} className="surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{c.name} <Badge className="ml-1" tone={c.status === "queued" ? "success" : c.status === "cancelled" ? "danger" : "neutral"}>{c.status}</Badge></h2>
                <p className="text-sm text-muted">Subject: {c.subject}</p>
                <p className="text-xs text-subtle">Audience: opted-in users{c.audience_language && ` · ${languageName(c.audience_language)}`}{c.audience_genre_id && ` · ${genreName(c.audience_genre_id)} fans`}{c.status === "queued" && ` · ${c.queued_count} queued`}</p>
              </div>
              <div className="flex gap-2">
                {c.status === "draft" && <ActionButton variant="primary" action={queueCampaignAction.bind(null, c.id)} confirm={`Queue “${c.name}” for all matching opted-in subscribers?`}>Queue for sending</ActionButton>}
                {(c.status === "draft" || c.status === "queued") && <ActionButton variant="danger" action={cancelCampaignAction.bind(null, c.id)} confirm="Cancel this campaign? Pending emails will not be sent.">Cancel</ActionButton>}
              </div>
            </div>
            <details className="mt-3"><summary className="cursor-pointer text-sm text-muted">Preview body</summary><p className="mt-2 whitespace-pre-wrap rounded-xl bg-ink-850 p-3 text-sm">{c.body}</p></details>
          </li>
        ))}
        {!campaigns.length && <li className="text-sm text-muted">No campaigns yet.</li>}
      </ul>
      <section className="surface max-w-3xl p-5 sm:p-6" aria-labelledby="new-campaign">
        <h2 id="new-campaign" className="text-xl font-semibold">New campaign draft</h2>
        <ActionForm action={createCampaignAction} submitLabel="Save draft" className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Internal name" htmlFor="c-name"><Input id="c-name" name="name" required minLength={3} maxLength={120} /></Field>
          <Field label="Email subject" htmlFor="c-subject"><Input id="c-subject" name="subject" required minLength={3} maxLength={150} /></Field>
          <Field label="Audience language" htmlFor="c-lang"><Select id="c-lang" name="audienceLanguage" defaultValue=""><option value="">Any</option>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</Select></Field>
          <Field label="Audience genre" htmlFor="c-genre"><Select id="c-genre" name="audienceGenreId" defaultValue=""><option value="">Any</option>{GENRES.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</Select></Field>
          <div className="sm:col-span-2"><Field label="Message (plain text)" htmlFor="c-body" hint="No unverifiable claims, prices or offers unless they are confirmed."><Textarea id="c-body" name="body" rows={6} required minLength={10} maxLength={5000} /></Field></div>
        </ActionForm>
      </section>
    </div>
  );
}
