#!/usr/bin/env bash
# Daily DB backup, keeps 14 days. cron: 0 3 * * *  cd /opt/cargo-go && ./scripts/backup.sh
set -euo pipefail
mkdir -p backups
docker compose --env-file .env.prod -f docker-compose.prod.yml exec -T db pg_dump -U postgres cargo | gzip > "backups/cargo-$(date +%F).sql.gz"
find backups -name 'cargo-*.sql.gz' -mtime +14 -delete
