#!/usr/bin/env bash
# usage: scripts/make-admin.sh +998901234567   (the user must have logged in once so the row exists)
set -euo pipefail
PHONE="$1"
: "${HMAC_KEY:?set HMAC_KEY}"; : "${DATABASE_URL:?set DATABASE_URL}"
HASH=$(printf 'phone:%s' "$PHONE" | openssl dgst -sha256 -hmac "$HMAC_KEY" -hex | awk '{print $NF}')
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "UPDATE users SET role='admin' WHERE phone_hash='$HASH' RETURNING id, role;"
