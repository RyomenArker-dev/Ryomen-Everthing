# Ticket availability providers

Movie Radar only shows tickets as available when a **verified source** says so. It never scrapes
booking websites and never infers availability from TMDB or release dates. When no source is
connected for a cinema the UI says: "Live availability not connected yet."

## Source types

| Adapter key | Kind | Mode | How data arrives |
|---|---|---|---|
| `manual` | `cinema_owner_manual` | push | A verified cinema owner updates shows in the owner portal |
| `admin_link` | `admin_verified_link` | push | An admin records a booking link they opened and checked |
| `authorised_push` | `authorised_cinema_api` | webhook | The cinema's system posts signed updates to `/api/providers/ingest` |
| `licensed_push` | `licensed_platform_api` | webhook | A licensed booking platform posts signed updates (needs a partner agreement) |
| `authorised_feed` | `authorised_cinema_api` | poll | We fetch a JSON feed the cinema publishes for us (cron `sync-providers`) |
| `licensed_platform` | `licensed_platform_api` | poll | Placeholder: refuses to run until an adapter is written for a licensed API |

A source must be **active** and **verified** (Admin → Booking sources), its adapter must be fully
configured, the cinema must be verified, and `BOOKINGS_OPEN` needs an https booking link — otherwise
the update is stored as pending and triggers nothing.

## Signed push: `POST /api/providers/ingest`

Headers:

- `Content-Type: application/json`
- `X-MovieRadar-Timestamp`: Unix seconds (must be within 5 minutes)
- `X-MovieRadar-Signature`: `sha256=` + hex HMAC-SHA256 of `` `${timestamp}.${rawBody}` `` using
  `PROVIDER_INGEST_SECRET`

Body:

```json
{
  "sourceId": "<booking_sources.id>",
  "items": [
    {
      "cinemaId": "<cinemas.id>",
      "tmdbId": 12345,
      "showDate": "2026-12-20",
      "showTime": "18:30",
      "screenName": "Screen 2",
      "format": "2D",
      "status": "BOOKINGS_OPEN",
      "bookingUrl": "https://official-booking.example/show/987",
      "reference": "provider-show-id-987"
    }
  ]
}
```

`status` is one of `UPCOMING`, `NOT_YET_AVAILABLE`, `BOOKINGS_OPEN`, `SOLD_OUT`, `CANCELLED`,
`UNKNOWN`. Up to 500 items per request. `showTime` may be omitted for date-level availability.
If the source is linked to one cinema, items for other cinemas are rejected.

Response: `{ ok, accepted, queued, results: [{ index, status, verified, event | error }] }`.
Replaying the same update is safe: transitions are detected against the stored state, and events and
notifications carry unique idempotency keys, so followers are alerted once per show.

Example signer (Node):

```js
const body = JSON.stringify(payload);
const ts = Math.floor(Date.now() / 1000);
const sig = crypto.createHmac("sha256", process.env.PROVIDER_INGEST_SECRET).update(`${ts}.${body}`).digest("hex");
await fetch(`${APP_URL}/api/providers/ingest`, { method: "POST", body, headers: { "content-type": "application/json", "x-movieradar-timestamp": String(ts), "x-movieradar-signature": `sha256=${sig}` } });
```

`PROVIDER_INGEST_SECRET` is shared by all push sources; issue it only to authorised partners and
rotate it if a partner relationship ends. Per-source secrets are a sensible next step at scale.

## Polled feed format (`authorised_feed`)

`GET <base_url>` (optional `Authorization: Bearer <value of env var named in config.tokenEnv>`)
returns `{ "items": [ ...same item shape, without sourceId... ] }`.

## Writing a new adapter

Implement `BookingProvider` (`src/lib/booking/types.ts`) and register it in
`src/lib/booking/providers/registry.ts`:

```ts
export interface BookingProvider {
  key: string;                       // stored in booking_sources.provider_key
  kind: BookingSourceKind;
  displayName: string;
  mode: "push" | "webhook" | "poll";
  configurationProblem(source): string | null;   // null when ready
  fetchAvailability?(source, ctx): Promise<AvailabilitySnapshot[]>; // poll mode only
}
```

Only integrate with documented APIs you are authorised to use. Keep credentials in environment
variables and store only the variable name in the source's `config`.
