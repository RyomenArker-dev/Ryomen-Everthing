"use client";

import { keepValuesOnSubmit } from "@/components/ui/useActionToast";
import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { unsubscribeAction } from "@/features/public/actions";
import { initialState } from "@/features/result";

export function UnsubscribeForm({ token, label }: { token: string; label: string }) {
  const [state, action, pending] = useActionState(unsubscribeAction, initialState);
  if (state.ok && state.message) return <Notice tone="success">{state.message}</Notice>;
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4">
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      <input type="hidden" name="token" value={token} />
      <p>Stop receiving <strong>{label}</strong> by email?</p>
      <Checkbox name="everything" label="Unsubscribe me from all Movie Radar emails" description="Essential account messages, like password resets you request, are still sent." />
      <Button type="submit" loading={pending}>Unsubscribe</Button>
    </form>
  );
}
