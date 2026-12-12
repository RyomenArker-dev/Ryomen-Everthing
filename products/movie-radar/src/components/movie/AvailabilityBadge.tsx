import { AVAILABILITY, type AvailabilityStatus } from "@/lib/constants";
import { Badge } from "@/components/ui/Badge";

export function AvailabilityBadge({ status, verified = true }: { status: AvailabilityStatus; verified?: boolean }) {
  const meta = AVAILABILITY[status];
  if (!verified) return <Badge tone="muted">Unverified</Badge>;
  const tone = meta.tone === "success" ? "success" : meta.tone === "danger" ? "danger" : meta.tone === "neutral" ? "signal" : "muted";
  return (
    <Badge tone={tone} dot={status === "BOOKINGS_OPEN"}>
      {meta.label}
    </Badge>
  );
}
