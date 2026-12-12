"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";

export function SubNav({ items, label }: { items: { href: string; label: string }[]; label: string }) {
  const path = usePathname();
  return (
    <nav aria-label={label} className="scroll-rail -mx-4 flex gap-1 overflow-x-auto border-b border-line px-4">
      {items.map((i) => {
        const active = path === i.href || (i.href !== items[0].href && path.startsWith(i.href));
        return (
          <Link key={i.href} href={i.href} aria-current={active ? "page" : undefined} className={cn("shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition", active ? "border-gold-400 text-text" : "border-transparent text-muted hover:text-text")}>
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
