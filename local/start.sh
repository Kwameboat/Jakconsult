#!/usr/bin/env bash
# Start the JAK Consult CPD Academy on this computer (Mac or Linux).
# Needs Docker Desktop (or Docker Engine) running. First start takes 10-20 minutes.
set -euo pipefail
cd "$(dirname "$0")"

if ! docker info >/dev/null 2>&1; then
  echo "Docker isn't running. Start Docker Desktop, wait until it says it's running, then try again." >&2
  exit 1
fi

if [ ! -f .env ]; then
  secret() { openssl rand -base64 32 | tr -d '\n'; }
  hex() { openssl rand -hex 16; }
  admin_pw="Jak-$(openssl rand -hex 6)"
  db_pw="$(hex)"
  sed -e "s|__ADMIN_PASSWORD__|$admin_pw|" \
      -e "s|__DB_PASSWORD__|$db_pw|g" \
      -e "s|__SECRET_1__|$(secret)|" \
      -e "s|__SECRET_2__|$(secret)|" \
      -e "s|__SECRET_3__|$(secret)|" \
      env.template > .env
  echo "Created local/.env with a new admin password."
fi

echo "Building and starting (the first time downloads and builds a lot; please wait)..."
docker compose up -d --build

echo "Waiting for the academy to come up..."
for _ in $(seq 1 120); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -q app)" 2>/dev/null || echo starting)"
  [ "$status" = "healthy" ] && break
  sleep 5
done
if [ "$status" != "healthy" ]; then
  echo "The academy didn't start in time. See the logs with: docker compose logs app" >&2
  exit 1
fi

if [ ! -f .branded ]; then
  echo "Applying JAK Consult branding and signup fields..."
  docker compose exec -T app sh -c 'cd /app/api && uv run --no-sync python scripts/jak_cpd_setup.py --api http://localhost --email "$LEARNHOUSE_INITIAL_ADMIN_EMAIL" --password "$LEARNHOUSE_INITIAL_ADMIN_PASSWORD"' \
    && touch .branded
fi

email="$(grep '^LEARNHOUSE_INITIAL_ADMIN_EMAIL=' .env | cut -d= -f2-)"
pw="$(grep '^LEARNHOUSE_INITIAL_ADMIN_PASSWORD=' .env | cut -d= -f2-)"
echo
echo "The academy is running: open http://localhost"
echo "Admin sign-in: $email / $pw"
echo "Stop it with: docker compose -f local/docker-compose.yml down"
