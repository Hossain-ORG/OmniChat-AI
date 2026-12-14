#!/usr/bin/env bash
# Deploy or update the app. Run from the project folder on the server: bash deploy/deploy.sh
# Builds into a second folder while the old version keeps serving, then restarts (a few seconds).
set -euo pipefail
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then echo ".env is missing (copy .env.example and fill it in)"; exit 1; fi

echo "==> Pull latest code"
git pull --ff-only

echo "==> Install packages"
npm ci

echo "==> Database migrations"
npx prisma migrate deploy

current="$(cat .active-dist 2>/dev/null || echo .next-b)"
if [ "$current" = ".next-a" ]; then next=".next-b"; else next=".next-a"; fi

echo "==> Build into $next"
rm -rf "$next"
NODE_ENV=production NEXT_DIST_DIR="$next" NODE_OPTIONS="--max-old-space-size=1536" npm run build

echo "$next" > .active-dist

echo "==> Restart"
pm2 startOrReload deploy/ecosystem.config.cjs --update-env
pm2 save

echo "==> Live on $next. Logs: pm2 logs aialap"
