import type { Metadata } from "next";
import { Field, Select } from "@/components/ui/Form";
import { Notice } from "@/components/ui/States";
import { AvailabilityForm } from "@/components/manage/AvailabilityForm";
import { ShowtimeTable } from "@/components/manage/ShowtimeTable";
import { requirePermission } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { must } from "@/lib/db/types";
import { availabilityForCinema, listAllCinemas } from "@/lib/db/repo/cinemas";
import { getProvider } from "@/lib/booking/providers/registry";
import { adminAvailabilityAction } from "@/features/admin/actions";
import type { BookingSourceRow } from "@/lib/booking/types";

export const metadata: Metadata = { title: "Availability · Admin", robots: { index: false } };

export default async function AdminAvailability() {
  await requirePermission("showtimes.manage");
  const { service } = await getDb();
  const cinemas = await listAllCinemas(service);
  const sources = (must(await service.from("booking_sources").select("*").eq("is_active", true), "sources") as BookingSourceRow[]).filter((s) => getProvider(s.provider_key)?.mode === "push");
  const rows = (await Promise.all(cinemas.map((c) => availabilityForCinema(service, c, { includeUnverified: true })))).flat().sort((a, b) => a.showtime.show_date.localeCompare(b.showtime.show_date));
  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <section className="surface p-5 sm:p-6 xl:col-span-2" aria-labelledby="set">
        <h2 id="set" className="text-xl font-semibold">Record availability</h2>
        <Notice tone="warning" className="mt-3">Record <strong>Bookings Open</strong> only after you have opened the booking link yourself and seen tickets on sale. Alerts go out immediately for verified cinemas and sources.</Notice>
        <div className="mt-5">
          <AvailabilityForm
            action={adminAvailabilityAction}
            cinemas={cinemas.map((c) => ({ id: c.id, name: `${c.name}${c.verification_status !== "verified" ? " (unverified)" : ""}` }))}
            extra={
              <Field label="Booking source" htmlFor="a-source" hint="Default: your admin-verified link source.">
                <Select id="a-source" name="sourceId" defaultValue="">
                  <option value="">Admin-verified link (default)</option>
                  {sources.map((s) => <option key={s.id} value={s.id}>{s.name}{s.is_verified ? "" : " (unverified source)"}</option>)}
                </Select>
              </Field>
            }
          />
        </div>
      </section>
      <section className="xl:col-span-3" aria-labelledby="all">
        <h2 id="all" className="mb-4 text-xl font-semibold">Upcoming showtimes ({rows.length})</h2>
        <ShowtimeTable rows={rows} showCinema />
      </section>
    </div>
  );
}
