"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { fieldErrorsOf, keepValuesOnSubmit } from "@/components/ui/useActionToast";
import { applyForCinemaAction } from "@/features/owner/actions";
import { initialState } from "@/features/result";
import { CinemaFields } from "./CinemaForm";

export function OwnerApplyForm({ cinemas, email }: { cinemas: { id: string; name: string }[]; email: string }) {
  const [state, action, pending] = useActionState(applyForCinemaAction, initialState);
  const [mode, setMode] = useState<"existing" | "new">(cinemas.length ? "existing" : "new");
  const e = fieldErrorsOf(state);
  if (state.ok && state.message) return <Notice tone="success">{state.message}</Notice>;
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-6" noValidate>
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      <fieldset className="space-y-3">
        <legend className="text-lg font-semibold">1. Your cinema</legend>
        <input type="hidden" name="mode" value={mode} />
        {cinemas.length > 0 && (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cinema">
            <Button type="button" size="sm" variant={mode === "existing" ? "primary" : "secondary"} aria-pressed={mode === "existing"} onClick={() => setMode("existing")}>It&apos;s listed</Button>
            <Button type="button" size="sm" variant={mode === "new" ? "primary" : "secondary"} aria-pressed={mode === "new"} onClick={() => setMode("new")}>Add a new cinema</Button>
          </div>
        )}
        {mode === "existing" ? (
          <Field label="Cinema" htmlFor="cinemaId" error={e.cinemaId}>
            <Select id="cinemaId" name="cinemaId" defaultValue="" required>
              <option value="" disabled>Choose your cinema</option>
              {cinemas.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        ) : (
          <CinemaFields errors={e} />
        )}
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-lg font-semibold">2. Ownership details</legend>
        <Field label="Registered business name" htmlFor="businessName" error={e.businessName}><Input id="businessName" name="businessName" required /></Field>
        <Field label="Your role" htmlFor="roleAtCinema" error={e.roleAtCinema}><Input id="roleAtCinema" name="roleAtCinema" placeholder="Owner, manager…" required /></Field>
        <Field label="Contact name" htmlFor="contactName" error={e.contactName}><Input id="contactName" name="contactName" autoComplete="name" required /></Field>
        <Field label="Contact email" htmlFor="contactEmail" error={e.contactEmail}><Input id="contactEmail" name="contactEmail" type="email" defaultValue={email} required /></Field>
        <Field label="Contact phone" htmlFor="contactPhone" error={e.contactPhone}><Input id="contactPhone" name="contactPhone" type="tel" /></Field>
        <div className="sm:col-span-2">
          <Field label="How can we verify you?" htmlFor="proofDescription" error={e.proofDescription} hint="e.g. trade licence number, GST registration, or an email from the cinema's official domain. Don't upload or paste ID numbers you don't want to share — we'll contact you.">
            <Textarea id="proofDescription" name="proofDescription" rows={4} required />
          </Field>
        </div>
      </fieldset>
      <Button type="submit" loading={pending} size="lg">Submit application</Button>
    </form>
  );
}
