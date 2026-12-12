"use client";

import { startTransition, useEffect, useRef } from "react";
import type { ActionResult } from "@/features/result";
import { useToast } from "./Toast";

/** Show a toast whenever a server action returns a new result. */
export function useActionToast(state: ActionResult<unknown>, opts: { onSuccess?: () => void; errorToast?: boolean } = {}) {
  const toast = useToast();
  const last = useRef(state);
  const { onSuccess, errorToast = true } = opts;
  useEffect(() => {
    if (state === last.current) return;
    last.current = state;
    if (state.ok) {
      if (state.message) toast(state.message, "success");
      onSuccess?.();
    } else if (errorToast) toast(state.error, "error");
  }, [state, toast, onSuccess, errorToast]);
}

export function fieldErrorsOf(state: ActionResult<unknown>): Record<string, string> {
  return state.ok ? {} : state.fields ?? {};
}

/**
 * React resets uncontrolled fields after a `<form action>` submission, which
 * would wipe what the user typed when validation fails. Dispatch manually
 * instead (keeping `action` for no-JS progressive enhancement).
 */
export function keepValuesOnSubmit(dispatch: (form: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    startTransition(() => dispatch(form));
  };
}
