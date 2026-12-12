"use client";

import { useActionState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/States";
import { useToast } from "@/components/ui/Toast";
import { useActionToast, keepValuesOnSubmit } from "@/components/ui/useActionToast";
import { initialState, type ActionResult } from "@/features/result";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "signal";

/** A button that runs a (pre-bound) server action and toasts the result. */
export function ActionButton({ action, children, variant = "secondary", size = "sm", confirm }: { action: () => Promise<ActionResult>; children: ReactNode; variant?: Variant; size?: "sm" | "md"; confirm?: string }) {
  const [pending, start] = useTransition();
  const toast = useToast();
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      loading={pending}
      onClick={() => {
        if (confirm && !window.confirm(confirm)) return;
        start(async () => {
          const r = await action();
          toast(r.ok ? r.message ?? "Done" : r.error, r.ok ? "success" : "error");
        });
      }}
    >
      {children}
    </Button>
  );
}

/** A form bound to a `(prev, formData)` server action, with inline error + toast. */
export function ActionForm({ action, children, submitLabel, submitVariant = "primary", className }: { action: (prev: ActionResult, form: FormData) => Promise<ActionResult>; children: ReactNode; submitLabel: string; submitVariant?: Variant; className?: string }) {
  const [state, formAction, pending] = useActionState(action, initialState);
  useActionToast(state, { errorToast: false });
  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className={className ?? "space-y-3"}>
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      {children}
      <Button type="submit" variant={submitVariant} size="sm" loading={pending}>{submitLabel}</Button>
    </form>
  );
}
