#!/usr/bin/env bash
# راه‌اندازی موقت پروژه بدون نیاز به دسترسی root (وقتی XAMPP Apache/MySQL از Manager روشن نیستند)
# - MariaDB خود XAMPP روی 127.0.0.1:3307 با datadir داخل .runtime/mysql-data
# - PHP built-in server روی http://localhost:8080/takhtjamshid/
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
XAMPP="${XAMPP_DIR:-/Applications/XAMPP/xamppfiles}"
RUNTIME="${XAMPP_RUNTIME_DIR:-$ROOT/.runtime}"
DATA_DIR="$RUNTIME/mysql-data"
LOG_DIR="$RUNTIME/logs"
PHP_BIN="$XAMPP/bin/php"
MARIADB_BIN="$XAMPP/sbin/mariadbd"
MYSQL_BIN="$XAMPP/bin/mysql"
APP_DIR="$XAMPP/htdocs/takhtjamshid-app"
DB_PORT="${LOCAL_DB_PORT:-3307}"
WEB_PORT="${LOCAL_WEB_PORT:-8080}"

mkdir -p "$DATA_DIR" "$LOG_DIR" \
  "$RUNTIME/storage/app/private" "$RUNTIME/storage/app/public" \
  "$RUNTIME/storage/framework/cache/data" "$RUNTIME/storage/framework/sessions" \
  "$RUNTIME/storage/framework/views" "$RUNTIME/storage/logs"

# 1) Initialize a user-owned MariaDB data directory on first run
if [ ! -d "$DATA_DIR/mysql" ]; then
  echo "==> Initializing local MariaDB data directory ..."
  "$XAMPP/bin/mariadb-install-db" \
    --no-defaults \
    --basedir="$XAMPP" \
    --datadir="$DATA_DIR" \
    --auth-root-authentication-method=normal \
    --skip-test-db >/dev/null 2>&1
fi

# 2) Start MariaDB if not already running
if ! "$MYSQL_BIN" --protocol=tcp -h127.0.0.1 -P"$DB_PORT" -u root -e "SELECT 1" >/dev/null 2>&1; then
  echo "==> Starting local MariaDB on 127.0.0.1:$DB_PORT ..."
  nohup "$MARIADB_BIN" \
    --no-defaults \
    --basedir="$XAMPP" \
    --datadir="$DATA_DIR" \
    --plugin-dir="$XAMPP/lib/mysql/plugin" \
    --lc-messages-dir="$XAMPP/share/mysql" \
    --port="$DB_PORT" \
    --bind-address=127.0.0.1 \
    --socket="$RUNTIME/mysql.sock" \
    --pid-file="$RUNTIME/mysql.pid" \
    --log-error="$LOG_DIR/mysql.err" \
    >/dev/null 2>&1 &

  for i in $(seq 1 30); do
    if "$MYSQL_BIN" --protocol=tcp -h127.0.0.1 -P"$DB_PORT" -u root -e "SELECT 1" >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
fi

"$MYSQL_BIN" --protocol=tcp -h127.0.0.1 -P"$DB_PORT" -u root -e "CREATE DATABASE IF NOT EXISTS takhtjamshid CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;" >/dev/null

# 3) Migrate + first-run seed (only if users table is empty)
cd "$APP_DIR"
DB_HOST=127.0.0.1 DB_PORT="$DB_PORT" DB_DATABASE=takhtjamshid DB_USERNAME=root DB_PASSWORD= \
  "$PHP_BIN" artisan migrate --force >/dev/null
USERS=$(DB_HOST=127.0.0.1 DB_PORT="$DB_PORT" DB_DATABASE=takhtjamshid DB_USERNAME=root DB_PASSWORD= \
  "$PHP_BIN" -r 'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); echo App\Models\User::count();')
if [ "$USERS" = "0" ]; then
  if [ -n "${INITIAL_OWNER_EMAIL:-}" ] && [ -n "${INITIAL_OWNER_PASSWORD:-}" ]; then
    echo "==> Initializing production base (owner: $INITIAL_OWNER_EMAIL) ..."
    DB_HOST=127.0.0.1 DB_PORT="$DB_PORT" DB_DATABASE=takhtjamshid DB_USERNAME=root DB_PASSWORD= \
      INITIAL_OWNER_NAME="${INITIAL_OWNER_NAME:-مدیرعامل}" \
      INITIAL_OWNER_EMAIL="$INITIAL_OWNER_EMAIL" \
      INITIAL_OWNER_PASSWORD="$INITIAL_OWNER_PASSWORD" \
      "$PHP_BIN" artisan app:init-production --no-interaction >/dev/null
  else
    echo "NOTE: database is empty. Set INITIAL_OWNER_EMAIL and INITIAL_OWNER_PASSWORD and rerun to initialize the owner account."
  fi
fi

# 4) Start PHP built-in server if not running
if ! curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$WEB_PORT/takhtjamshid/"; then
  echo "==> Starting PHP server on http://localhost:$WEB_PORT/takhtjamshid/ ..."
  DB_HOST=127.0.0.1 DB_PORT="$DB_PORT" DB_DATABASE=takhtjamshid DB_USERNAME=root DB_PASSWORD= \
  APP_STORAGE_PATH="$RUNTIME/storage" \
  LOG_CHANNEL=stderr \
  nohup "$PHP_BIN" -S "127.0.0.1:$WEB_PORT" -t "$XAMPP/htdocs" "$ROOT/scripts/local/router.php" \
    >"$LOG_DIR/php-server.log" 2>&1 &
  echo $! > "$RUNTIME/php-server.pid"
  sleep 1
fi

echo "✔ Local runtime is up: http://localhost:$WEB_PORT/takhtjamshid/"
echo "  MariaDB: 127.0.0.1:$DB_PORT (data: $DATA_DIR)"
echo "  Stop with: scripts/local/stop-local.sh"
