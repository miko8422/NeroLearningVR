#!/usr/bin/env bash
cd "$(dirname "$0")"
echo "Starting PICO Wireless ADB Hub on http://localhost:8780 ..."
if command -v open >/dev/null 2>&1; then
  open "http://localhost:8780" &
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://localhost:8780" &
fi
exec node src/server.mjs
