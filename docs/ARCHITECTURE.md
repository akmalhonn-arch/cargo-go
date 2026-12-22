# Architecture & Threat Model

## 1. System overview
Modular monolith (Node/TypeScript, Fastify) so one small team ships fast; modules have strict boundaries
(`auth`, `catalog`, `trips`, `realtime`, `drivers`) and can be split into services later.

```
Mobile (RN/Expo, iOS+Android)          Admin web (later)
   │ HTTPS (TLS1.3, pinned)  │ WSS            │ HTTPS
   ▼                         ▼                ▼
        Reverse proxy / WAF (TLS termination, IP rate limits)
                     │
           API + Realtime (Fastify)  ── Redis: GEO index, OTP, rate limits, shift/active cache, (pub/sub for scale-out)
                     │
           PostgreSQL + PostGIS (source of truth)      Object storage (docs/photos, signed URLs)
                     │
           SMS gateway (OTP)    Routing engine (OSRM/Valhalla — replaces the 1.3x road factor)
```

**Dispatch flow:** shipper `POST /v1/trips` (Idempotency-Key) → quote + insert (`requested`) → Redis
`GEOSEARCH` on `drv:{region}:{truck}` (3 → 6 → 12 km rings) → `dispatch.offer` over WebSocket → driver
`POST /accept` → row-locked transition to `matched` (unique index guarantees one active job per driver) →
live `trip.driver_location` to the shipper only → milestones → `delivered` needs the 4-digit POD OTP the
shipper holds → shipper `confirm` → `completed`.

**Multi-region:** `regions` is the tenant. Region is derived from the pickup point (`ST_DWithin` on
`regions.center/service_radius_m`). Truck availability (`region_truck_types`), tariffs and commission
(`tariffs`), districts and default locale are rows. Adding Fergana = inserting rows. Redis keys and
indexes include `region_id`; at scale, partition `trips` by region / shard by `region_id`.

**Pricing:** upfront fare = `max(round500(base + ceil(km)*per_km), min_fare)`. Bid-based mode: add a
`bids` table + `bid.*` events; keep the same state machine (matching = accepted bid).

## 2. Trip state machine
`requested → matched → en_route_pickup → loading → in_transit → delivered → completed`, plus `cancelled`.
Defined once in `backend/src/trips/stateMachine.ts` as (from, to, actor) triples. Every transition runs in one
DB transaction under `SELECT … FOR UPDATE`, writes `trip_events` + `audit_log`, then emits events post-commit.

## 3. Threat model (STRIDE, condensed)
| Threat | Vector | Control (where) |
|---|---|---|
| Spoofing | OTP brute force / SMS pumping | 6-digit OTP, 5 attempts, 5-min TTL, per-phone & per-IP throttles, HMAC-stored codes (`auth/otp.ts`) |
| Spoofing | Stolen refresh token | Rotation + reuse detection kills the token family; bound to `deviceId`; stored in Keychain/Keystore; only sha256 stored server-side |
| Spoofing | Privilege escalation at signup | Role limited to shipper/driver; admins provisioned out-of-band; driver must be admin-approved before any dispatch |
| Tampering | Skipping/forging trip states | Server-side state machine + actor check + row lock; client never sends status except allowed driver milestones |
| Tampering | Double booking / retries | `Idempotency-Key` unique per shipper; partial unique index = 1 active trip/driver |
| Repudiation | "I never delivered / cancelled" | Append-only `trip_events` and `audit_log`; revoke UPDATE/DELETE on them for the app DB role |
| Info disclosure | IDOR on trips/docs | Object-level checks in `getTripFor` / `resolveActor` (404 on non-participants); admin scoped by region |
| Info disclosure | PII leak from DB dump | Phone (AES-256-GCM + HMAC lookup hash), plates, POD OTP encrypted; keys from KMS/secret manager; log redaction |
| Info disclosure | Location tracking abuse | Drivers' coordinates accepted only on shift or active trip; shared only with that trip's shipper; stale entries expire in 45 s |
| Info disclosure | Document access | Object storage private; short-lived (≤5 min) signed URLs minted after authz check |
| DoS | API/WebSocket flooding | Global + per-route rate limits (Redis-backed), 4 KB WS frames, 1 location msg/s, body limit 256 KB |
| Fraud | Fake POD / collusion | POD OTP attempts capped; geofence check (driver within N m of dropoff) recommended before `delivered`; anomaly alerts on cancel/accept patterns |
| EoP | MITM on public Wi-Fi | TLS 1.3 only at the edge, HSTS, certificate/public-key pinning in the app (with backup pin + remote kill-switch) |
| Webhooks | Forged payment/SMS callbacks | Verify HMAC signature + timestamp window + replay cache before processing (add when payments land) |

**Hardening checklist before launch:** run PostgreSQL with a least-privilege role (no DDL, no delete on audit);
enable RLS on `trips` as defense-in-depth; secrets in a manager (not env files); dependency scanning + SBOM;
mobile: jailbreak/root detection (advisory), `FLAG_SECURE` on OTP screens, disable backups of token storage;
masked calling via a telephony proxy (roadmap) so numbers are never exposed; pen-test the OTP and refresh flows;
data-retention policy and consent text aligned with Uzbekistan's personal data law (localisation of data on servers
in Uzbekistan may be required — confirm with counsel).
