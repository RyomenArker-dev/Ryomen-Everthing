import { isCatalogueDemo, isDemoMode } from "@/lib/env";

export function DemoBanner() {
  const db = isDemoMode();
  const catalogue = isCatalogueDemo();
  if (!db && !catalogue) return null;
  const parts = [db && "accounts and cinemas are stored in memory", catalogue && "movies are fictional sample titles"].filter(Boolean);
  return (
    <div role="note" className="border-b border-warning/30 bg-warning/10 text-center text-xs font-medium text-warning">
      <p className="container-page py-2">
        <strong>DEMO MODE</strong> — {parts.join("; ")}. No real messages are sent. Connect Supabase and TMDB in <code>.env</code> for live data.
      </p>
    </div>
  );
}
