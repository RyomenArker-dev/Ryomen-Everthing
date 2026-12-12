import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

const control =
  "w-full rounded-xl bg-ink-850 px-3.5 py-2.5 text-[0.95rem] text-text placeholder:text-subtle ring-1 ring-inset ring-line-strong transition focus:outline-none focus:ring-2 focus:ring-gold-400 aria-[invalid=true]:ring-danger";

export function Field({ label, htmlFor, error, hint, children, className }: { label: string; htmlFor: string; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-sm font-semibold text-text">{label}</label>
      {children}
      {hint && !error && <p id={`${htmlFor}-hint`} className="text-xs text-muted">{hint}</p>}
      {error && <p id={`${htmlFor}-error`} className="text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

export function Input({ className, invalid, ...props }: ComponentProps<"input"> & { invalid?: boolean }) {
  return <input {...props} aria-invalid={invalid || undefined} className={cn(control, "h-11", className)} />;
}

export function Textarea({ className, invalid, ...props }: ComponentProps<"textarea"> & { invalid?: boolean }) {
  return <textarea {...props} aria-invalid={invalid || undefined} className={cn(control, "min-h-28", className)} />;
}

export function Select({ className, invalid, children, ...props }: ComponentProps<"select"> & { invalid?: boolean }) {
  return (
    <select {...props} aria-invalid={invalid || undefined} className={cn(control, "h-11 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23a9a59b%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:14px] bg-[right_0.9rem_center] bg-no-repeat pr-9", className)}>
      {children}
    </select>
  );
}

export function Checkbox({ label, description, className, ...props }: ComponentProps<"input"> & { label: ReactNode; description?: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 rounded-xl p-2 -m-2 hover:bg-white/[0.03]", className)}>
      <input type="checkbox" {...props} className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer appearance-none rounded-md bg-ink-850 ring-1 ring-inset ring-line-strong transition checked:bg-gold-400 checked:ring-gold-400 checked:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23060608%22 stroke-width=%223.5%22><path d=%22M5 12l5 5L20 7%22/></svg>')] bg-[length:14px] bg-center bg-no-repeat" />
      <span>
        <span className="block text-sm font-semibold text-text">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
      </span>
    </label>
  );
}

/** Selectable pill used for genres, languages and interests. */
export function ChoiceChip({ checked, label, sub, ...props }: ComponentProps<"input"> & { label: string; sub?: string }) {
  return (
    <label className="group relative cursor-pointer">
      <input type="checkbox" checked={checked} {...props} className="peer sr-only" />
      <span className="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-muted ring-1 ring-inset ring-line-strong transition peer-checked:bg-gold-400/15 peer-checked:text-gold-200 peer-checked:ring-gold-400/60 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-gold-400 group-hover:text-text">
        {label}
        {sub && <span className="text-xs font-normal opacity-80">{sub}</span>}
      </span>
    </label>
  );
}
