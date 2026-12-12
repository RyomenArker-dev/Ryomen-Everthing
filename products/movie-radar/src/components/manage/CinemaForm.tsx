"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { fieldErrorsOf, useActionToast, keepValuesOnSubmit } from "@/components/ui/useActionToast";
import { initialState, type ActionResult } from "@/features/result";
import type { CinemaRow } from "@/types/db";

export function CinemaFields({ cinema, errors }: { cinema?: Partial<CinemaRow>; errors: Record<string, string> }) {
  const f = (name: string, label: string, value: string | number | null | undefined, props: React.ComponentProps<"input"> = {}, hint?: string) => (
    <Field label={label} htmlFor={`c-${name}`} error={errors[name]} hint={hint}>
      <Input id={`c-${name}`} name={name} defaultValue={value ?? ""} invalid={Boolean(errors[name])} {...props} />
    </Field>
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">{f("name", "Cinema name", cinema?.name, { required: true, maxLength: 120 })}</div>
      <div className="sm:col-span-2">{f("address", "Full address", cinema?.address, { required: true, maxLength: 300 })}</div>
      {f("locality", "Locality / area", cinema?.locality)}
      {f("postalCode", "PIN code", cinema?.postal_code, { inputMode: "numeric", maxLength: 6 })}
      {f("latitude", "Latitude", cinema?.latitude, { inputMode: "decimal" }, "Optional, for map links")}
      {f("longitude", "Longitude", cinema?.longitude, { inputMode: "decimal" })}
      {f("mapUrl", "Map link (https)", cinema?.map_url, { type: "url" })}
      {f("websiteUrl", "Official website (https)", cinema?.website_url, { type: "url" })}
      <div className="sm:col-span-2">{f("officialBookingUrl", "Official booking page (https)", cinema?.official_booking_url, { type: "url" }, "Only a page operated by the cinema or a platform it has authorised.")}</div>
      {f("screens", "Number of screens", cinema?.screens, { type: "number", min: 1, max: 50 })}
      {f("amenities", "Amenities (comma separated)", cinema?.amenities?.join(", "), {}, "e.g. Dolby Atmos, Recliners, Parking")}
    </div>
  );
}

export function CinemaForm({ action, cinema, submitLabel = "Save cinema" }: { action: (prev: ActionResult, form: FormData) => Promise<ActionResult>; cinema?: Partial<CinemaRow>; submitLabel?: string }) {
  const [state, formAction, pending] = useActionState(action, initialState);
  useActionToast(state, { errorToast: false });
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="space-y-5" noValidate>
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      <CinemaFields cinema={cinema} errors={fieldErrorsOf(state)} />
      <Button type="submit" loading={pending}>{submitLabel}</Button>
    </form>
  );
}
