import type { ReactNode } from "react";
import { cn } from "./cn";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-xl", className)} aria-hidden />;
}

export function PosterSkeletonRow({ count = 6 }: { count?: number }) {
  return (
    <div className="flex gap-4 overflow-hidden" role="status" aria-label="Loading movies">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="w-36 shrink-0 sm:w-44">
          <Skeleton className="aspect-[2/3] w-full rounded-2xl" />
          <Skeleton className="mt-3 h-4 w-4/5" />
          <Skeleton className="mt-2 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("surface flex flex-col items-center px-6 py-12 text-center", className)}>
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-gold-400/10 text-2xl text-gold-300 ring-1 ring-gold-400/30" aria-hidden>
        {icon ?? "◎"}
      </div>
      <h3 className="text-xl font-semibold">{title}</h3>
      {description && <div className="mt-2 max-w-md text-sm text-muted">{description}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", description, action }: { title?: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className="surface flex flex-col items-center border-danger/30 px-6 py-12 text-center">
      <div className="mb-4 grid h-14 w-14 place-items-center rounded-full bg-danger/10 text-2xl text-danger ring-1 ring-danger/30" aria-hidden>!</div>
      <h3 className="text-xl font-semibold">{title}</h3>
      {description && <div className="mt-2 max-w-md text-sm text-muted">{description}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "warning" | "success" | "danger"; children: ReactNode; className?: string }) {
  const tones = {
    info: "border-signal-400/30 bg-signal-500/10 text-signal-300",
    warning: "border-warning/30 bg-warning/10 text-warning",
    success: "border-success/30 bg-success/10 text-success",
    danger: "border-danger/30 bg-danger/10 text-danger",
  };
  return <div className={cn("rounded-2xl border px-4 py-3 text-sm", tones[tone], className)}>{children}</div>;
}
