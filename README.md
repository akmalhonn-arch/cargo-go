# Cargo — on-demand freight dispatch (Namangan-first, multi-region ready)
Ad-free by design. Docs: `docs/ARCHITECTURE.md` (architecture + threat model), `docs/API_CONTRACTS.md`,
`docs/RENDER.md` (quick staging on Render), `docs/DEPLOY.md` (VPS deployment, Uzbek), `docs/PILOT_PLAN.md` (testing with real people, Uzbek).

```
db/           schema.sql (PostGIS, region-aware) + seed.sql (Namangan, trucks, cargo, tariffs)
backend/      Fastify + TypeScript API/WebSocket, Dockerfile, public/ (admin panel), scripts/ (e2e, make-admin)
mobile/       Expo (React Native, TS): auth, shipper booking + tracking, driver onboarding/shift/offers/milestones, 4 languages
deploy/       Caddyfile (auto-HTTPS)         docker-compose.prod.yml   .env.prod.example
scripts/      backup.sh, make-admin-prod.sh  .github/workflows/ci.yml
```

## Local run
```bash
docker compose up -d                                   # PostGIS (schema+seed) + Redis
cd backend && npm i && cp .env.example .env            # add OTP_BYPASS_PHONES/OTP_BYPASS_CODE for local testing
set -a && . ./.env && set +a && npm run dev
npm run e2e                                            # full trip flow against the running API (needs bypass phones, see scripts/e2e.ts)
cd ../mobile && npm i && cp .env.example .env && npx expo install --fix && npx expo start
```
Note: Expo Go cannot use certificate pinning and Android maps need a Google Maps key; use `eas build --profile preview` for real devices.

## Still missing before public launch
Document upload (signed URLs) · geofence check on `delivered` · push notifications · background location · masked calling ·
payments/commission settlement · routing engine (distance uses straight-line x1.3) · durable dispatch queue + Redis pub/sub for >1 API instance ·
RLS/DB-role hardening · load + pen tests · terms/privacy policy.
