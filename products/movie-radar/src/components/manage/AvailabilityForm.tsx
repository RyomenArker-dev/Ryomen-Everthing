"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { fieldErrorsOf, keepValuesOnSubmit, useActionToast } from "@/components/ui/useActionToast";
import { initialState, type ActionResult } from "@/features/result";
import { AVAILABILITY, AVAILABILITY_STATUSES } from "@/lib/constants";
import { MoviePicker } from "./MoviePicker";

export function AvailabilityForm({
  action,
  cinemas,
  fixedCinemaId,
  extra,
}: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
  cinemas?: { id: string; name: string }[];
  fixedCinemaId?: string;
  extra?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, initialState);
  const [status, setStatus] = useState("NOT_YET_AVAILABLE");
  const [key, setKey] = useState(0);
  useActionToast(state, { errorToast: false, onSuccess: () => setKey((k) => k + 1) });
  const e = fieldErrorsOf(state);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form key={key} action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="space-y-4" noValidate>
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      {fixedCinemaId ? (
        <input type="hidden" name="cinemaId" value={fixedCinemaId} />
      ) : (
        <Field label="Cinema" htmlFor="a-cinema" error={e.cinemaId}>
          <Select id="a-cinema" name="cinemaId" required defaultValue="">
            <option value="" disabled>Choose a cinema</option>
            {cinemas?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Movie" htmlFor="a-movie" error={e.tmdbId}><MoviePicker invalid={Boolean(e.tmdbId)} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Show date" htmlFor="a-date" error={e.showDate}><Input id="a-date" name="showDate" type="date" min={today} required defaultValue={today} /></Field>
        <Field label="Show time" htmlFor="a-time" error={e.showTime} hint="Leave empty for a whole-day listing"><Input id="a-time" name="showTime" type="time" /></Field>
        <Field label="Screen" htmlFor="a-screen" error={e.screenName}><Input id="a-screen" name="screenName" maxLength={40} placeholder="Screen 1" /></Field>
        <Field label="Format" htmlFor="a-format" error={e.format}><Input id="a-format" name="format" maxLength={20} placeholder="2D, 3D, IMAX…" /></Field>
      </div>
      <Field label="Availability" htmlFor="a-status" error={e.status}>
        <Select id="a-status" name="status" value={status} onChange={(ev) => setStatus(ev.target.value)}>
          {AVAILABILITY_STATUSES.map((s) => <option key={s} value={s}>{AVAILABILITY[s].label}</option>)}
        </Select>
      </Field>
      <Field label={status === "BOOKINGS_OPEN" ? "Booking link (required)" : "Booking link"} htmlFor="a-url" error={e.bookingUrl} hint="An https link to the official booking page for this show.">
        <Input id="a-url" name="bookingUrl" type="url" placeholder="https://" required={status === "BOOKINGS_OPEN"} invalid={Boolean(e.bookingUrl)} />
      </Field>
      {extra}
      <Button type="submit" loading={pending}>Save availability</Button>
    </form>
  );
}
