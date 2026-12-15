#!/usr/bin/env bash
# استقرار سامانهٔ مدیریت تسک تخت جمشید روی XAMPP (Apache + MySQL + PHP خود XAMPP)
#
# استفاده:
#   scripts/deploy-xampp.sh              # بیلد فرانت + همگام‌سازی + مهاجرت‌ها
#   RUN_SEED=1 scripts/deploy-xampp.sh   # درج داده‌های نمونه (پایگاه‌دادهٔ خالی یا بازنشانی رمزهای دمو)
#
# پیش‌نیاز: Apache و MySQL در XAMPP Manager روشن باشند.
#
# ساختار خروجی در htdocs:
#   takhtjamshid/       ریشهٔ سند عمومی (index.php، .htaccess، SPA و assets)  →  http://localhost/takhtjamshid/
#   takhtjamshid-app/   اپلیکیشن Laravel (با .htaccess مسدود از دسترسی وب)
#
# آدرس: http://localhost/takhtjamshid/

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
XAMPP_DIR="${XAMPP_DIR:-/Applications/XAMPP/xamppfiles}"
PHP_BIN="$XAMPP_DIR/bin/php"
MYSQL_BIN="$XAMPP_DIR/bin/mysql"
HTDOCS_DIR="${XAMPP_HTDOCS_DIR:-$XAMPP_DIR/htdocs}"
PUBLIC_DIR="${XAMPP_PUBLIC_DIR:-$HTDOCS_DIR/takhtjamshid}"
APP_DIR="${XAMPP_APP_DIR:-$HTDOCS_DIR/takhtjamshid-app}"
BASE_PATH="${APP_BASE_PATH:-/takhtjamshid/}"
DB_NAME="${DB_NAME:-takhtjamshid}"

if [ ! -x "$PHP_BIN" ]; then
  echo "XAMPP PHP not found at $PHP_BIN" >&2
  exit 1
fi

echo "==> [1/6] Building frontend (base: $BASE_PATH)"
cd "$ROOT/frontend"
VITE_BASE_PATH="$BASE_PATH" VITE_API_BASE="${BASE_PATH%/}/api" npm run build --silent

echo "==> [2/6] Ensuring MySQL database '$DB_NAME' exists"
"$MYSQL_BIN" -u root -e "CREATE DATABASE IF NOT EXISTS \`$DB_NAME\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

echo "==> [3/6] Syncing Laravel app to $APP_DIR"
mkdir -p "$APP_DIR"
rsync -a --delete \
  --exclude 'storage/' \
  --exclude 'bootstrap/cache/*.php' \
  --exclude 'tests/' \
  --exclude '.phpunit.cache' \
  --exclude '.phpunit.result.cache' \
  --exclude 'database/*.sqlite*' \
  --exclude 'node_modules/' \
  "$ROOT/backend/" "$APP_DIR/"

# Block every direct web request to the application directory (Apache 2.4)
cat > "$APP_DIR/.htaccess" <<'HTACCESS'
Require all denied
Options -Indexes
HTACCESS

mkdir -p \
  "$APP_DIR/storage/app/private" \
  "$APP_DIR/storage/app/public" \
  "$APP_DIR/storage/framework/cache/data" \
  "$APP_DIR/storage/framework/sessions" \
  "$APP_DIR/storage/framework/views" \
  "$APP_DIR/storage/logs" \
  "$APP_DIR/bootstrap/cache"

echo "==> [4/6] Preparing public document root at $PUBLIC_DIR"
mkdir -p "$PUBLIC_DIR"
# Clean previous build output but keep the document root itself
rm -rf "$PUBLIC_DIR/assets" "$PUBLIC_DIR/index.html"

# SPA build
cp -R "$ROOT/frontend/dist/." "$PUBLIC_DIR/"

# Front controller pointing at the sibling application directory + rewrite rules
cp "$ROOT/scripts/xampp/index.php" "$PUBLIC_DIR/index.php"
cp "$ROOT/backend/public/.htaccess" "$PUBLIC_DIR/.htaccess"

# Static files expected by web requests
for file in favicon.ico robots.txt; do
  if [ -f "$ROOT/backend/public/$file" ]; then
    cp "$ROOT/backend/public/$file" "$PUBLIC_DIR/$file"
  fi
done

# XAMPP Apache runs as the "daemon" user; everything must be readable and storage writable.
# Apache (daemon) owns some runtime files/dirs; chmod failures on those are expected and safe to ignore.
chmod -R a+rX "$APP_DIR" "$PUBLIC_DIR" 2>/dev/null || true
chmod -R a+rwX "$APP_DIR/storage" "$APP_DIR/bootstrap/cache" 2>/dev/null || true

echo "==> [5/6] Running migrations with XAMPP PHP"
cd "$APP_DIR"
"$PHP_BIN" artisan optimize:clear --quiet >/dev/null 2>&1 || true
"$PHP_BIN" artisan migrate --force

if [ "${RUN_SEED:-0}" = "1" ]; then
  echo "==> [6/6] Seeding demo data (RUN_SEED=1)"
  "$PHP_BIN" artisan db:seed --force
else
  echo "==> [6/6] Skipping seed (set RUN_SEED=1 to seed demo data)"
fi

echo
echo "✔ XAMPP deployment complete."
echo "   URL:      http://localhost${BASE_PATH}"
echo "   Public:   $PUBLIC_DIR"
echo "   App:      $APP_DIR"
echo "   Make sure Apache and MySQL are running in XAMPP Manager."
