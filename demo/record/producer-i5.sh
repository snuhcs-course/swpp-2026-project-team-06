#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

# The integration runner reseeds its database. Create a fresh local DB for each take.
compose=(docker compose -f server/docker-compose.yml)
database="farmclub_demo_397_$(date +%s)_$$"
"${compose[@]}" up -d --wait db
"${compose[@]}" exec -T db createdb -U farmclub "$database"
trap '"${compose[@]}" exec -T db dropdb -U farmclub --force "$database"' EXIT
export DATABASE_URL="postgresql+psycopg://farmclub:farmclub@127.0.0.1:5432/$database"
export FARMCLUB_API_URL=http://localhost:8000 FARMCLUB_PRODUCER_URL=http://localhost:8082 FARMCLUB_CONSUMER_URL=http://localhost:8081
export DEMO_HQ=1 FARMCLUB_I5_PRODUCER_DEMO=1 FARMCLUB_INTEGRATION_SKIP_DOCKER=1 FARMCLUB_INTEGRATION_API=0
export SOURCE_ANALYSIS_PROVIDER=mock SOURCE_ANALYSIS_ENABLED=true ANTHROPIC_API_KEY= OPENROUTER_API_KEY=
unset DEMO_PROFILE
node scripts/run-integration.mjs scripts/e2e/producer-i5-demo.spec.ts
