#!/usr/bin/env bash
# ساخت بستهٔ انتشار لینوکس (Docker Compose + Nginx + MySQL) — سامانهٔ مدیریت تسک تخت جمشید
# استفاده: bash scripts/linux/build-release.sh [--skip-build]
# خروجی: release/takhtjamshid-linux.tar.gz (+ فایل sha256)
# این اسکریپت روی مک/لینوکس توسعه اجرا می‌شود و نیازی به root ندارد.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$ROOT_DIR"

SKIP_BUILD=0
while [[ $# -gt 0 ]]; do
    case "$1" in
        --skip-build) SKIP_BUILD=1; shift ;;
        -h|--help) sed -n '2,5p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) echo "گزینهٔ ناشناخته: $1" >&2; exit 1 ;;
    esac
done

say() { printf '[build-release] %s\n' "$*"; }

for required in backend frontend scripts/linux docs docker-compose.yml .env.example README.md; do
    [[ -e "$required" ]] || { echo "Missing required path: $required" >&2; exit 1; }
done

# بررسی بیلد تولیدی فرانت‌اند (SPA با base=/ و API=/api)
if [[ "$SKIP_BUILD" -eq 0 ]]; then
    if ! command -v npm >/dev/null 2>&1; then
        echo "npm not found; install Node.js 22+ or run with --skip-build" >&2
        exit 1
    fi
    if [[ ! -d "$ROOT_DIR/frontend/node_modules" ]]; then
        say "Installing frontend dependencies (npm ci)..."
        (cd "$ROOT_DIR/frontend" && npm ci --no-audit --no-fund)
    fi
    say "Building production frontend bundle..."
    (cd "$ROOT_DIR/frontend" && VITE_BASE_PATH=/ VITE_API_BASE=/api npm run build)
fi

# اطمینان از وجود اسکریپت‌ها و مجوز اجرا
chmod +x "$ROOT_DIR"/scripts/linux/*.sh
bash -n "$ROOT_DIR"/scripts/linux/*.sh

mkdir -p "$ROOT_DIR/release"
OUT="$ROOT_DIR/release/takhtjamshid-linux.tar.gz"
TMP="$OUT.tmp"
rm -f "$TMP"

say "Creating archive: $OUT"
COPYFILE_DISABLE=1 tar -czf "$TMP" \
    --exclude='.DS_Store' \
    --exclude='._*' \
    --exclude='*.log' \
    --exclude='.git' \
    --exclude='.gitignore' \
    --exclude='.idea' \
    --exclude='.vscode' \
    --exclude='.runtime' \
    --exclude='archive' \
    --exclude='release' \
    --exclude='certs' \
    --exclude='backups' \
    --exclude='node_modules' \
    --exclude='vendor' \
    --exclude='frontend/dist' \
    --exclude='.env' \
    --exclude='backend/.env' \
    --exclude='backend/.env.bak.*' \
    --exclude='*.sqlite' \
    --exclude='*.sqlite-*' \
    --exclude='*.bak' \
    --exclude='.phpunit.cache' \
    --exclude='.phpunit.result.cache' \
    --exclude='backend/tests' \
    --exclude='backend/phpunit.xml' \
    --exclude='backend/bootstrap/cache/*.php' \
    --exclude='backend/storage/logs/*.log' \
    --exclude='frontend/src/**/*.test.*' \
    backend frontend scripts/linux docs docker-compose.yml .env.example README.md

# بررسی نبود فایل حساس در بسته
if tar -tzf "$TMP" | grep -Eq '(^|/)(\.env|\.env\.bak[^/]*)$|(^|/)(archive|release|certs|\.runtime|node_modules|vendor)/'; then
    echo "ERROR: archive contains forbidden files:" >&2
    tar -tzf "$TMP" | grep -E '(^|/)(\.env|\.env\.bak[^/]*)$|(^|/)(archive|release|certs|\.runtime|node_modules|vendor)/' >&2 || true
    rm -f "$TMP"
    exit 1
fi

mv "$TMP" "$OUT"
if command -v sha256sum >/dev/null 2>&1; then
    (cd "$ROOT_DIR/release" && sha256sum "$(basename "$OUT")" > "$(basename "$OUT").sha256")
else
    (cd "$ROOT_DIR/release" && shasum -a 256 "$(basename "$OUT")" > "$(basename "$OUT").sha256")
fi

say "Done: $OUT"
ls -lh "$OUT" "$OUT.sha256"
say "Top-level entries:"
tar -tzf "$OUT" | awk -F/ '{print $1}' | sort -u | sed 's/^/  - /'
say "Files: $(tar -tzf "$OUT" | wc -l | tr -d ' ')"
