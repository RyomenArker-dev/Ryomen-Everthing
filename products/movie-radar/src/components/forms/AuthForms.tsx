"use client";

import { keepValuesOnSubmit } from "@/components/ui/useActionToast";
import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Checkbox, Field, Input } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { requestPasswordResetAction, signInAction, signUpAction, updatePasswordAction } from "@/features/auth/actions";
import { initialState, type ActionResult } from "@/features/result";

function errorsOf(state: ActionResult) {
  return state.ok ? {} : state.fields ?? {};
}

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signInAction, initialState);
  const e = errorsOf(state);
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      <Field label="Email" htmlFor="email" error={e.email}><Input id="email" name="email" type="email" autoComplete="email" required invalid={Boolean(e.email)} /></Field>
      <Field label="Password" htmlFor="password" error={e.password}><Input id="password" name="password" type="password" autoComplete="current-password" required invalid={Boolean(e.password)} /></Field>
      <div className="flex justify-end"><Link href="/forgot-password" className="text-sm text-muted hover:text-text">Forgot password?</Link></div>
      <Button type="submit" loading={pending} className="w-full" size="lg">Sign in</Button>
    </form>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signUpAction, initialState);
  const e = errorsOf(state);
  if (state.ok && state.message) return <Notice tone="success">{state.message}</Notice>;
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      <Field label="Your name" htmlFor="displayName" error={e.displayName}><Input id="displayName" name="displayName" autoComplete="name" required invalid={Boolean(e.displayName)} /></Field>
      <Field label="Email" htmlFor="email" error={e.email}><Input id="email" name="email" type="email" autoComplete="email" required invalid={Boolean(e.email)} /></Field>
      <Field label="Password" htmlFor="password" error={e.password} hint="At least 10 characters, with a letter and a number."><Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} invalid={Boolean(e.password)} /></Field>
      <Checkbox name="acceptTerms" required label={<>I agree to the <Link href="/terms" className="text-gold-300 underline">Terms</Link> and <Link href="/privacy" className="text-gold-300 underline">Privacy policy</Link></>} description={e.acceptTerms} />
      <p className="text-xs text-muted">We&apos;ll never send promotional messages unless you opt in. Ticket alerts are only sent for movies you choose.</p>
      <Button type="submit" loading={pending} className="w-full" size="lg">Create account</Button>
    </form>
  );
}

export function ResetRequestForm() {
  const [state, action, pending] = useActionState(requestPasswordResetAction, initialState);
  if (state.ok && state.message) return <Notice tone="success">{state.message}</Notice>;
  const e = errorsOf(state);
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4" noValidate>
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      <Field label="Email" htmlFor="email" error={e.email}><Input id="email" name="email" type="email" autoComplete="email" required /></Field>
      <Button type="submit" loading={pending} className="w-full" size="lg">Send reset link</Button>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action, pending] = useActionState(updatePasswordAction, initialState);
  const e = errorsOf(state);
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4" noValidate>
      {state.ok && state.message && <Notice tone="success">{state.message} <Link href="/dashboard" className="underline">Go to dashboard</Link></Notice>}
      {!state.ok && <Notice tone="danger">{state.error}</Notice>}
      <Field label="New password" htmlFor="password" error={e.password} hint="At least 10 characters, with a letter and a number."><Input id="password" name="password" type="password" autoComplete="new-password" required /></Field>
      <Field label="Confirm new password" htmlFor="confirm" error={e.confirm}><Input id="confirm" name="confirm" type="password" autoComplete="new-password" required /></Field>
      <Button type="submit" loading={pending} className="w-full" size="lg">Update password</Button>
    </form>
  );
}
