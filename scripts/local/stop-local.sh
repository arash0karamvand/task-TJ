#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RUNTIME="${XAMPP_RUNTIME_DIR:-$ROOT/.runtime}"
XAMPP="${XAMPP_DIR:-/Applications/XAMPP/xamppfiles}"

if [ -f "$RUNTIME/mysql.pid" ]; then
  PID="$(cat "$RUNTIME/mysql.pid" || true)"
  if [ -n "${PID:-}" ] && kill -0 "$PID" 2>/dev/null; then
    kill "$PID" 2>/dev/null || true
    echo "Stopped local MariaDB (pid $PID)"
  fi
  rm -f "$RUNTIME/mysql.pid"
fi

PID_FILE="$RUNTIME/php-server.pid"
if [ -f "$PID_FILE" ]; then
  PID="$(cat "$PID_FILE" || true)"
  if [ -n "${PID:-}" ] && kill -0 "$PID" 2>/dev/null; then
    kill "$PID" 2>/dev/null || true
    echo "Stopped local PHP server (pid $PID)"
  fi
  rm -f "$PID_FILE"
else
  pkill -f "php -S 127.0.0.1:${LOCAL_WEB_PORT:-8080}" 2>/dev/null || true
fi
