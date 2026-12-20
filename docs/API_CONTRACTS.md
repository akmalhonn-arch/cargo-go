# API & Realtime contracts (v1)
Base: `https://api.<domain>/v1` · JSON · `Authorization: Bearer <access>` · errors: `{ "error": { "code", "message?" } }`

## Auth
| Method | Path | Body → Response |
|---|---|---|
| POST | `/auth/otp/request` | `{phone:"+998…", deviceId}` → `{sent:true}` |
| POST | `/auth/otp/verify` | `{phone, code, deviceId, role?:"shipper"\|"driver"}` → `{accessToken, refreshToken, expiresIn}` |
| POST | `/auth/refresh` | `{refreshToken, deviceId}` → new pair (old token becomes invalid) |
| POST | `/auth/logout` | → `{ok:true}` |

## Catalog
`GET /catalog` → `{region, cargoTypes[], truckTypes[{id,code,name{4 locales},max_weight_kg,max_volume_m3,base_uzs,per_km_uzs,min_fare_uzs,compatible_cargo[]}], districts[]}`

## Trips
| Role | Method | Path | Notes |
|---|---|---|---|
| shipper | POST | `/trips/quote` | `{pickup{lat,lng,address?}, dropoff, truckTypeId, cargoTypeId, weightKg, volumeM3?}` → `{distanceKm, etaMin, fareUzs, commissionBps}` |
| shipper | POST | `/trips` | same + `note?`; header **`Idempotency-Key`** required; 201 new / 200 replay; response includes `deliveryOtp` (shipper only) |
| any | GET | `/trips` · `/trips/:id` | own trips only (404 otherwise) |
| driver | GET | `/trips/nearby?lat&lng&radiusKm` | polling fallback for open jobs matching the driver's active vehicle |
| driver | POST | `/trips/:id/accept` · `/release` | 409 `driver_already_has_active_trip`, 403 `driver_not_eligible` |
| driver | POST | `/trips/:id/status` | `{to:"en_route_pickup"\|"loading"\|"in_transit"\|"delivered", otp?}` — `delivered` requires 4-digit `otp` |
| shipper | POST | `/trips/:id/confirm` | `delivered → completed` |
| shipper/driver/admin | POST | `/trips/:id/cancel` | allowed states per state machine |

## Driver & Admin
`POST /driver/onboard {truckTypeId, plate}` · `GET /admin/drivers?status=pending` · `POST /admin/drivers/:id/verification {status:"approved"|"rejected"}`
(Planned: `POST /documents/presign` → signed upload URL; `GET /documents/:id/url` → ≤5-min signed read URL after authz.)

## WebSocket `wss://api.<domain>/v1/ws`
Auth: `Authorization: Bearer <access>` on the upgrade request. Frames ≤ 4 KB: `{ "type": string, "data": object }`.

Client → server
- `shift.set {online:boolean, truckTypeId?}` (driver) → `shift.ok` | `error{driver_not_eligible}`
- `driver.location {lat,lng,heading?,speed?}` (driver; ~1/s; ignored unless on shift or on an active trip)
- `ping` → `pong`

Server → client
- `dispatch.offer {tripId, fareUzs, distanceKm, pickupAddress, dropoffAddress, expiresInS}` (drivers)
- `trip.updated {tripId, status}` (shipper + driver)
- `trip.driver_location {tripId, lat, lng, heading?, speed?, at}` (shipper of the active trip only)
- `error {code}`

Reconnect with exponential backoff + jitter; on reconnect, refetch `GET /trips/:id` to resync.
