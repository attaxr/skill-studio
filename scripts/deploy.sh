#!/usr/bin/env bash
# Builds and starts Skill Studio and a self-hosted Convex backend with docker compose.
# Usage: scripts/deploy.sh   (run again to redeploy; data stays in the "data" volume)
set -euo pipefail

cd "$(dirname "$0")/.."
command -v docker >/dev/null || { echo "Docker is not installed." >&2; exit 1; }

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Created .env from .env.example."
fi
if ! grep -q '^INSTANCE_SECRET=.\+' .env; then
  secret=$(openssl rand -hex 32)
  sed -i.bak "s/^INSTANCE_SECRET=.*/INSTANCE_SECRET=$secret/" .env && rm -f .env.bak
  echo "Generated INSTANCE_SECRET in .env. Keep it: the admin key depends on it."
fi

echo "Starting the Convex backend..."
docker compose up -d --wait backend

admin_key=$(docker compose exec -T backend ./generate_admin_key.sh | tr -d '\r' | tail -n 1)

echo "Pushing the Convex functions..."
CONVEX_SELF_HOSTED_ADMIN_KEY="$admin_key" docker compose --profile deploy run --rm --build convex-deploy

echo "Building and starting the app..."
docker compose up -d --build --wait web dashboard

set -a; . ./.env; set +a
cat <<MSG

Skill Studio is running.
  App:        http://localhost:${WEB_PORT:-3000}
  Dashboard:  http://localhost:${DASHBOARD_PORT:-6791}
  Admin key:  $admin_key   (sign in to the dashboard with it)
MSG
