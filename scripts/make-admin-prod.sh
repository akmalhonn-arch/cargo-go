#!/usr/bin/env bash
# usage (on the server, in the project folder): ./scripts/make-admin-prod.sh +998901234567
# The person must have signed in once (e.g. on /admin or in the app) so that the user row exists.
set -euo pipefail
PHONE="$1"
HMAC_KEY=$(grep '^HMAC_KEY=' .env.prod | cut -d= -f2-)
HASH=$(printf 'phone:%s' "$PHONE" | openssl dgst -sha256 -hmac "$HMAC_KEY" -hex | awk '{print $NF}')
docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T db psql -U postgres cargo -c "UPDATE users SET role='admin' WHERE phone_hash='$HASH' RETURNING id, role;"
