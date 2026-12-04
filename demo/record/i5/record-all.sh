#!/usr/bin/env bash
# I5 demo (DEV-398). Records consumer -> producer -> AI & operations on a freshly seeded local stack, then compiles.
# 1) Terminal A: DEMO_DB=farmclub_demo_i5 SOURCE_ANALYSIS_PROVIDER=mock SOURCE_ANALYSIS_ENABLED=true npm run demo
# 2) Terminal B: FARMCLUB_ADMIN_TOKEN=<token printed by npm run demo> SOURCE_OCR_MODEL_DIR=<ocr-models dir> \
#      SOURCE_OCR_MODEL_SHA256=<manifest hash> bash demo/record/i5/record-all.sh
# Needs `cd server && uv sync --frozen --extra ocr` and ffmpeg. A Chromium window opens while recording.
# Order matters: the producer part answers the question it seeds; restart `npm run demo` before a full re-take.
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${FARMCLUB_ADMIN_TOKEN:?}" "${SOURCE_OCR_MODEL_DIR:?}" "${SOURCE_OCR_MODEL_SHA256:?}"
export DATABASE_URL="${DATABASE_URL:-postgresql+psycopg://farmclub:farmclub@127.0.0.1:5432/${DEMO_DB:-farmclub_demo_i5}}"
for part in ${*:-consumer producer ai}; do node "demo/record/i5/$part.mjs"; done
node demo/record/i5/compile.mjs
