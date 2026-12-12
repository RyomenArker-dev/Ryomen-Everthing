import type { ReactNode } from "react";
import { cn } from "./cn";

type Tone = "neutral" | "muted" | "success" | "danger" | "gold" | "signal" | "warning";
const tones: Record<Tone, string> = {
  neutral: "bg-white/[0.07] text-text ring-line-strong",
  muted: "bg-white/[0.04] text-muted ring-line",
  success: "bg-success/12 text-success ring-success/35",
  danger: "bg-danger/12 text-danger ring-danger/35",
  gold: "bg-gold-400/12 text-gold-300 ring-gold-400/35",
  signal: "bg-signal-500/15 text-signal-300 ring-signal-400/35",
  warning: "bg-warning/12 text-warning ring-warning/35",
};

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", tones[tone], className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <Badge tone="warning" className={className}>
      Demo
    </Badge>
  );
}
