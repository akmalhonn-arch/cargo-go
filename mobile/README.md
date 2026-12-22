# Mobile (Expo + TypeScript) — planned structure
```
app/                     expo-router screens
  (auth)/phone.tsx, otp.tsx
  (shipper)/index.tsx    map-first booking: pin pickup/drop-off -> cargo -> truck -> quote -> confirm
  (shipper)/trip/[id].tsx  live map, status timeline, POD OTP display
  (driver)/index.tsx     shift toggle, offers sheet (dispatch.offer), accept/reject
  (driver)/trip/[id].tsx milestone buttons, POD OTP entry, navigation deep-link
src/api/client.ts        fetch wrapper: refresh single-flight, idempotency keys, SSL pinning
src/lib/secure.ts        Keychain/Keystore token storage
src/i18n/                uz-Latn, uz-Cyrl, ru, en (+ server-provided catalog names)
src/lib/format.ts        UZS formatting
src/realtime/            WebSocket client: backoff+jitter, resync via GET /trips/:id
```
Rules: no ad/analytics SDKs that profile users; background location only while the driver is on shift or on a trip;
set `FLAG_SECURE`/hide-in-app-switcher on OTP screens; map tiles via a provider you control the key for.
