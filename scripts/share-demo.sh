#!/usr/bin/env bash
# Expose the local SAVS demo (frontend + API proxy) via LocalTunnel.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_PORT="${FRONTEND_PORT:-5173}"
BACKEND_PORT="${BACKEND_PORT:-5000}"

if ! curl -sf "http://127.0.0.1:${FRONTEND_PORT}" >/dev/null; then
  echo "Frontend is not running on port ${FRONTEND_PORT}."
  echo "Start it with: cd ${ROOT}/frontend && npm run dev"
  exit 1
fi

if ! curl -sf "http://127.0.0.1:${BACKEND_PORT}/api/health" >/dev/null 2>&1; then
  if ! curl -sf "http://127.0.0.1:${BACKEND_PORT}/api/attendance/active-sessions" >/dev/null 2>&1; then
    echo "Backend is not running on port ${BACKEND_PORT}."
    echo "Start it with: cd ${ROOT}/backend && source ../venv/bin/activate && python run.py"
    exit 1
  fi
fi

PUBLIC_IP="$(curl -sf https://api.ipify.org || curl -sf https://ifconfig.me || echo 'unknown')"

echo ""
echo "SAVS public demo tunnel"
echo "======================="
echo "Share this link: (printed below once LocalTunnel starts)"
echo ""
echo "If LocalTunnel asks for a password, enter this IP:"
echo "  ${PUBLIC_IP}"
echo ""
echo "Keep this terminal open while colleagues review the demo."
echo ""

exec npx --yes localtunnel --port "${FRONTEND_PORT}"
