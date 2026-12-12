"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { fieldErrorsOf, useActionToast, keepValuesOnSubmit } from "@/components/ui/useActionToast";
import { deleteAccountAction, updateProfileAction } from "@/features/user/actions";
import { initialState } from "@/features/result";

export function ProfileForm({ displayName }: { displayName: string }) {
  const [state, action, pending] = useActionState(updateProfileAction, initialState);
  useActionToast(state);
  const e = fieldErrorsOf(state);
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4" noValidate>
      <Field label="Display name" htmlFor="displayName" error={e.displayName}>
        <Input id="displayName" name="displayName" defaultValue={displayName} autoComplete="name" required maxLength={80} invalid={Boolean(e.displayName)} />
      </Field>
      <Button type="submit" loading={pending}>Save profile</Button>
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteAccountAction, initialState);
  const e = fieldErrorsOf(state);
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4" noValidate>
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      <Field label="Type DELETE to confirm" htmlFor="confirm" error={e.confirm}>
        <Input id="confirm" name="confirm" autoComplete="off" required className="max-w-60" invalid={Boolean(e.confirm)} />
      </Field>
      <Button type="submit" variant="danger" loading={pending}>Delete my account permanently</Button>
    </form>
  );
}
