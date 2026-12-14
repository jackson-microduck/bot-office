#!/bin/sh
# Tell Bot Office what a bot is doing.
#
# Setup:
#   export OFFICE_URL="https://your-service.onrender.com"
#   export REPORT_KEY="the-report-key"
#
# Status:
#   ./scripts/report.sh "Math" started "Practice problems"
#   ./scripts/report.sh "Math" done "Finished the set" "English"
#
# Weekly usage:
#   ./scripts/report.sh --usage 70 "2026-12-21T06:00:00Z"
#
# Needs curl and python3. The key stays in the environment, not in the repo.

set -eu

if [ -z "${OFFICE_URL:-}" ] || [ -z "${REPORT_KEY:-}" ]; then
  echo "Set OFFICE_URL and REPORT_KEY first." >&2
  exit 1
fi

OFFICE_URL=${OFFICE_URL%/}

if [ "${1:-}" = "--usage" ]; then
  if [ $# -ne 3 ]; then
    echo "Usage: ./scripts/report.sh --usage PERCENT_LEFT RESET_TIME" >&2
    exit 1
  fi
  payload=$(REPORT_PERCENT="$2" REPORT_RESET="$3" python3 - <<'PY'
import json, os
print(json.dumps({
    "percent_left": float(os.environ["REPORT_PERCENT"]),
    "resets_at": os.environ["REPORT_RESET"],
}))
PY
)
  curl -fsS -X POST "$OFFICE_URL/api/usage" \
    -H "Authorization: Bearer $REPORT_KEY" \
    -H "Content-Type: application/json" \
    -d "$payload"
  echo
  exit 0
fi

if [ $# -lt 3 ] || [ $# -gt 4 ]; then
  echo 'Usage: ./scripts/report.sh "Bot Name" started|milestone|waiting|error|done|idle "short text" ["Handoff Bot"]' >&2
  exit 1
fi

payload=$(REPORT_BOT="$1" REPORT_STATUS="$2" REPORT_TEXT="$3" REPORT_HANDOFF="${4:-}" python3 - <<'PY'
import json, os
body = {
    "bot": os.environ["REPORT_BOT"],
    "status": os.environ["REPORT_STATUS"],
    "text": os.environ["REPORT_TEXT"],
}
handoff = os.environ.get("REPORT_HANDOFF") or ""
if handoff:
    body["handoff_to"] = handoff
print(json.dumps(body))
PY
)

curl -fsS -X POST "$OFFICE_URL/api/report" \
  -H "Authorization: Bearer $REPORT_KEY" \
  -H "Content-Type: application/json" \
  -d "$payload"
echo
