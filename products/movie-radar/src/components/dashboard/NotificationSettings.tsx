"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/components/ui/Toast";
import { fieldErrorsOf, useActionToast, keepValuesOnSubmit } from "@/components/ui/useActionToast";
import { confirmPhoneAction, disableWhatsAppAction, saveNotificationSettingsAction, startPhoneVerificationAction } from "@/features/user/actions";
import { initialState, type ActionResult } from "@/features/result";

export interface PrefsView {
  emailEnabled: boolean;
  bookingAlerts: boolean;
  releaseReminders: boolean;
  weeklyDigest: boolean;
  marketingOptIn: boolean;
  whatsappEnabled: boolean;
  whatsappPhoneMasked: string | null;
  whatsappVerified: boolean;
}

export function EmailPreferencesForm({ prefs, email, emailVerified }: { prefs: PrefsView; email: string; emailVerified: boolean }) {
  const [v, setV] = useState({ emailEnabled: prefs.emailEnabled, bookingAlerts: prefs.bookingAlerts, releaseReminders: prefs.releaseReminders, weeklyDigest: prefs.weeklyDigest, marketingOptIn: prefs.marketingOptIn });
  const [pending, start] = useTransition();
  const toast = useToast();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.checked }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveNotificationSettingsAction(v);
          toast(r.ok ? r.message ?? "Saved" : r.error, r.ok ? "success" : "error");
        });
      }}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        Email alerts go to <span className="font-semibold text-text">{email}</span>
        {emailVerified ? <Badge tone="success">verified</Badge> : <Badge tone="warning">not verified</Badge>}
      </div>
      <Checkbox checked={v.emailEnabled} onChange={set("emailEnabled")} label="Email notifications" description="Master switch for every email except essential account messages (password reset, security notices)." />
      <fieldset className="space-y-3 border-l border-line pl-4" disabled={!v.emailEnabled}>
        <legend className="sr-only">What to send</legend>
        <Checkbox checked={v.bookingAlerts} onChange={set("bookingAlerts")} label="Ticket booking alerts" description="When verified bookings open for movies you follow." />
        <Checkbox checked={v.releaseReminders} onChange={set("releaseReminders")} label="Release reminders" description="The day before a followed movie releases." />
        <Checkbox checked={v.weeklyDigest} onChange={set("weeklyDigest")} label="Weekly recommendations" description="A short weekly email based on your Movie DNA." />
        <Checkbox checked={v.marketingOptIn} onChange={set("marketingOptIn")} label="News and offers from Movie Radar" description="Occasional announcements. Off unless you turn it on." />
      </fieldset>
      <p className="text-xs text-muted">These choices also apply to WhatsApp (booking alerts and release reminders only). Each change is recorded in your consent history below.</p>
      <Button type="submit" loading={pending}>Save preferences</Button>
    </form>
  );
}

export function WhatsAppSettings({ prefs, available }: { prefs: PrefsView; available: boolean }) {
  const [startState, startAction, starting] = useActionState(startPhoneVerificationAction, initialState as ActionResult<{ devCode?: string; phone: string }>);
  const [confirmState, confirmAction, confirming] = useActionState(confirmPhoneAction, initialState);
  const [disabling, startDisable] = useTransition();
  const [changing, setChanging] = useState(false);
  const toast = useToast();
  useActionToast(startState, { errorToast: false });
  useActionToast(confirmState, { errorToast: false, onSuccess: () => setChanging(false) });
  const se = fieldErrorsOf(startState);
  const ce = fieldErrorsOf(confirmState);
  const codeSent = startState.ok && startState.data?.phone && !(confirmState.ok && confirmState.message);

  if (prefs.whatsappVerified && !changing) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">WhatsApp number</span>
          <span className="font-semibold">{prefs.whatsappPhoneMasked}</span>
          <Badge tone={prefs.whatsappEnabled ? "success" : "neutral"}>{prefs.whatsappEnabled ? "alerts on" : "off"}</Badge>
        </div>
        <p className="text-sm text-muted">Reply <strong>STOP</strong> to any Movie Radar WhatsApp message at any time to stop all WhatsApp alerts.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setChanging(true)}>Change number</Button>
          <Button
            variant="danger"
            loading={disabling}
            onClick={() =>
              startDisable(async () => {
                const r = await disableWhatsAppAction();
                toast(r.ok ? r.message ?? "Done" : r.error, r.ok ? "success" : "error");
              })
            }
          >
            Turn off WhatsApp alerts
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {!available && <Notice tone="info">WhatsApp delivery isn&apos;t connected in this environment. Verification uses a development code shown on screen and messages are simulated.</Notice>}
      <form action={startAction} onSubmit={keepValuesOnSubmit(startAction)} className="space-y-4" noValidate>
        {!startState.ok && <Notice tone="danger">{startState.error}</Notice>}
        <Field label="Mobile number" htmlFor="phone" error={se.phone} hint="Indian numbers can be entered without +91.">
          <Input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98765 43210" required invalid={Boolean(se.phone)} />
        </Field>
        <Checkbox
          name="consent"
          required
          label="I agree to receive WhatsApp messages from Movie Radar"
          description={<>Only ticket booking alerts and release reminders for movies and cinemas I follow. No promotions. Reply STOP to opt out at any time.{se.consent && <span className="block text-danger"> {se.consent}</span>}</>}
        />
        <Button type="submit" className="mt-2" loading={starting} variant={codeSent ? "secondary" : "primary"}>{codeSent ? "Send a new code" : "Send verification code"}</Button>
      </form>

      {codeSent && (
        <form action={confirmAction} onSubmit={keepValuesOnSubmit(confirmAction)} className="surface space-y-4 p-4" noValidate>
          {startState.ok && startState.message && <Notice tone="info">{startState.message}</Notice>}
          {startState.ok && startState.data?.devCode && (
            <p className="text-sm">Development code: <code className="rounded bg-ink-700 px-2 py-1 font-mono text-base tracking-widest text-gold-200">{startState.data.devCode}</code></p>
          )}
          {!confirmState.ok && <Notice tone="danger">{confirmState.error}</Notice>}
          <Field label="6-digit code" htmlFor="code" error={ce.code}>
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required className="max-w-40 font-mono tracking-widest" invalid={Boolean(ce.code)} />
          </Field>
          <Button type="submit" loading={confirming}>Verify number</Button>
        </form>
      )}
      {changing && <Button variant="ghost" onClick={() => setChanging(false)}>Cancel</Button>}
    </div>
  );
}
