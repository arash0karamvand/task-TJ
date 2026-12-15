#!/usr/bin/env bash
# ساخت بستهٔ انتشار ویندوز/IIS روی macOS/Linux (نیاز به PHP، Composer و Node)
# خروجی: release/takhtjamshid-iis.zip
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STAGE="$ROOT/.runtime/release-staging"
OUT_DIR="$ROOT/release"
OUT_ZIP="$OUT_DIR/takhtjamshid-iis.zip"
COMPOSER_BIN="${COMPOSER_BIN:-composer}"
PHP_BIN="${PHP_BIN:-php}"

echo "==> [1/6] Preparing staging directory"
rm -rf "$STAGE"
mkdir -p "$STAGE/scripts/windows" "$STAGE/docs" "$OUT_DIR"

echo "==> [2/6] Copying Laravel backend (production files only)"
rsync -a \
  --exclude '.git' \
  --exclude '.env' \
  --exclude '.idea' \
  --exclude '.DS_Store' \
  --exclude 'vendor/' \
  --exclude 'tests/' \
  --exclude 'phpunit.xml' \
  --exclude '.phpunit.cache' \
  --exclude '.phpunit.result.cache' \
  --exclude 'node_modules/' \
  --exclude 'README.md' \
  --exclude 'storage/logs/*' \
  --exclude 'storage/framework/cache/*' \
  --exclude 'storage/framework/sessions/*' \
  --exclude 'storage/framework/views/*' \
  --exclude 'storage/framework/testing/*' \
  --exclude 'storage/app/private/*' \
  --exclude 'storage/app/public/*' \
  --exclude 'bootstrap/cache/*.php' \
  --exclude 'database/*.sqlite*' \
  "$ROOT/backend/" "$STAGE/backend/"

mkdir -p \
  "$STAGE/backend/storage/app/private" \
  "$STAGE/backend/storage/app/public" \
  "$STAGE/backend/storage/framework/cache/data" \
  "$STAGE/backend/storage/framework/sessions" \
  "$STAGE/backend/storage/framework/views" \
  "$STAGE/backend/storage/logs" \
  "$STAGE/backend/bootstrap/cache"

echo "==> [3/6] Installing production Composer dependencies"
(
  cd "$STAGE/backend"
  "$COMPOSER_BIN" install --no-dev --no-interaction --no-progress --prefer-dist --no-scripts --no-autoloader --ignore-platform-reqs >/dev/null
  "$COMPOSER_BIN" dump-autoload --no-dev --optimize --classmap-authoritative --no-scripts >/dev/null
  "$PHP_BIN" artisan package:discover --ansi >/dev/null
)

echo "==> [4/6] Building React SPA for root path (base: /, API: /api)"
(
  cd "$ROOT/frontend"
  VITE_BASE_PATH="/" VITE_API_BASE="/api" npm run build --silent
)

echo "==> [5/6] Copying SPA build into backend/public + scripts + docs"
rm -rf "$STAGE/backend/public/assets" "$STAGE/backend/public/index.html"
cp -R "$ROOT/frontend/dist/." "$STAGE/backend/public/"
cp "$ROOT/scripts/windows/"* "$STAGE/scripts/windows/"
chmod +x "$STAGE/scripts/windows/"*.sh 2>/dev/null || true
cp "$ROOT/docs/IIS.md" "$STAGE/docs/IIS.md"
cp "$ROOT/README.md" "$STAGE/README.md"
cp "$ROOT/backend/.env.iis.example" "$STAGE/.env.iis.example"

# Ensure web.config is present
if [ ! -f "$STAGE/backend/public/web.config" ]; then
  echo "web.config missing in backend/public" >&2
  exit 1
fi

echo "==> [6/6] Creating release archive"
rm -f "$OUT_ZIP"
(
  cd "$STAGE"
  zip -rq "$OUT_ZIP" . -x '*.DS_Store' -x '__MACOSX/*'
)
shasum -a 256 "$OUT_ZIP" > "$OUT_ZIP.sha256"

SIZE=$(du -h "$OUT_ZIP" | awk '{print $1}')
echo
echo "✔ IIS release package created: $OUT_ZIP ($SIZE)"
echo "  SHA256: $(cut -d' ' -f1 "$OUT_ZIP.sha256")"
echo "  Upload this ZIP to the Windows Server and run (as Administrator):"
echo "    Expand-Archive .\\takhtjamshid-iis.zip C:\\takhtjamshid"
echo "    cd C:\\takhtjamshid\\scripts\\windows"
echo "    .\\install-all.ps1 -ReleaseZip C:\\temp\\takhtjamshid-iis.zip -HostName <SERVER-NAME-OR-IP>"
