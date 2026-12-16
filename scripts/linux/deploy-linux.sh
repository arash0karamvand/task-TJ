#!/usr/bin/env bash
# به‌روزرسانی نسخهٔ سامانهٔ مدیریت تسک تخت جمشید روی لینوکس (Docker Compose)
# استفاده: sudo bash scripts/linux/deploy-linux.sh [--backup] [--no-cache]
# فایل .env، پوشهٔ certs و حجم‌های داده (mysql_data, app_storage, ...) حفظ می‌شوند.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"

RUN_BACKUP=0
NO_CACHE=0
while [[ $# -gt 0 ]]; do
    case "$1" in
        --backup) RUN_BACKUP=1; shift ;;
        --no-cache) NO_CACHE=1; shift ;;
        -h|--help) sed -n '2,5p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) die "گزینهٔ ناشناخته: $1" ;;
    esac
done

APP_DIR="$(resolve_app_dir)"
cd "$APP_DIR"
[[ -f "$APP_DIR/.env" ]] || die "فایل .env پیدا نشد؛ ابتدا install-all.sh را اجرا کنید."

if [[ "$RUN_BACKUP" -eq 1 ]]; then
    log_info "Taking a backup before deployment..."
    bash "$APP_DIR/scripts/linux/backup-linux.sh"
fi

log_info "Rebuilding and restarting containers (volumes and .env are preserved)..."
BUILD_ARGS=(--build)
[[ "$NO_CACHE" -eq 1 ]] && BUILD_ARGS+=(--no-cache)
docker compose --env-file "$APP_DIR/.env" up -d "${BUILD_ARGS[@]}" --remove-orphans

log_info "Waiting for containers to become healthy..."
if ! wait_for_stack 600; then
    docker compose ps || true
    docker compose logs --tail=80 app db web || true
    die "استقرار ناموفق بود؛ لاگ‌ها را بررسی کنید."
fi

log_info "Ensuring migrations and caches are up to date..."
docker compose --env-file "$APP_DIR/.env" exec -T app php artisan migrate --force
docker compose --env-file "$APP_DIR/.env" exec -T app php artisan optimize

APP_URL="$(env_get APP_URL "$APP_DIR/.env")"
if [[ "$APP_URL" == https://* ]]; then
    curl -kfsS --max-time 10 -o /dev/null "https://127.0.0.1/healthz" || log_warn "بررسی /healthz ناموفق بود."
else
    curl -fsS --max-time 10 -o /dev/null "http://127.0.0.1/healthz" || log_warn "بررسی /healthz ناموفق بود."
fi

log_ok "به‌روزرسانی با موفقیت انجام شد. آدرس: ${APP_URL}"
