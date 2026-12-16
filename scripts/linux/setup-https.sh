#!/usr/bin/env bash
# راه‌اندازی/غیرفعال‌سازی HTTPS داخلی سامانهٔ مدیریت تسک تخت جمشید (Nginx در Docker)
# استفاده:
#   sudo bash scripts/linux/setup-https.sh [--hostname <IP|HOST>] [--force]
#   sudo bash scripts/linux/setup-https.sh --cert /path/fullchain.crt --key /path/privkey.key
#   sudo bash scripts/linux/setup-https.sh --disable
# بدون گزینه: اگر گواهی نباشد self-signed برای آدرس فعلی می‌سازد.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"

HOST_ARG=""
CERT_SRC=""
KEY_SRC=""
DISABLE=0
FORCE=0

while [[ $# -gt 0 ]]; do
    case "$1" in
        --hostname) HOST_ARG="${2:-}"; shift 2 ;;
        --cert) CERT_SRC="${2:-}"; shift 2 ;;
        --key) KEY_SRC="${2:-}"; shift 2 ;;
        --disable) DISABLE=1; shift ;;
        --force) FORCE=1; shift ;;
        -h|--help) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) die "گزینهٔ ناشناخته: $1" ;;
    esac
done

APP_DIR="$(resolve_app_dir)"
cd "$APP_DIR"
ENV_FILE="$APP_DIR/.env"
[[ -f "$ENV_FILE" ]] || die "فایل .env پیدا نشد؛ ابتدا install-all.sh را اجرا کنید."

CURRENT_URL="$(env_get APP_URL "$ENV_FILE")"
CURRENT_HOST=""
if [[ -n "$CURRENT_URL" ]]; then
    if [[ "$CURRENT_URL" =~ ^https?://\[([^]]+)\] ]]; then
        CURRENT_HOST="${BASH_REMATCH[1]}"
    else
        tmp="${CURRENT_URL#*://}"; tmp="${tmp%%/*}"; CURRENT_HOST="${tmp%%:*}"
    fi
fi

if [[ "$DISABLE" -eq 1 ]]; then
    [[ -n "$CURRENT_HOST" ]] || die "آدرس فعلی در .env پیدا نشد."
    set_env_value "APP_URL" "\"http://$(url_host "$CURRENT_HOST")\"" "$ENV_FILE"
    set_env_value "NGINX_CONF" "http.conf" "$ENV_FILE"
    docker compose --env-file "$ENV_FILE" up -d --force-recreate web
    curl -fsS --max-time 10 -o /dev/null "http://127.0.0.1/healthz" || die "سرویس وب روی HTTP پاسخ نداد."
    log_ok "HTTPS غیرفعال شد؛ سامانه روی http://${CURRENT_HOST}/ سرو می‌شود."
    exit 0
fi

HOST_NAME="${HOST_ARG:-$CURRENT_HOST}"
[[ -n "$HOST_NAME" ]] || HOST_NAME="$(detect_host_ip)"
[[ -n "$HOST_NAME" ]] || die "IP/نام سرور مشخص نیست؛ از --hostname استفاده کنید."
URL_HOST="$(url_host "$HOST_NAME")"

mkdir -p "$APP_DIR/certs"
if [[ -n "$CERT_SRC" || -n "$KEY_SRC" ]]; then
    [[ -n "$CERT_SRC" && -n "$KEY_SRC" ]] || die "برای گواهی سفارشی، هر دو گزینهٔ --cert و --key لازم است."
    [[ -s "$CERT_SRC" ]] || die "فایل گواهی پیدا نشد: $CERT_SRC"
    [[ -s "$KEY_SRC" ]] || die "فایل کلید پیدا نشد: $KEY_SRC"
    cp -f "$CERT_SRC" "$APP_DIR/certs/takhtjamshid.crt"
    cp -f "$KEY_SRC" "$APP_DIR/certs/takhtjamshid.key"
    chmod 644 "$APP_DIR/certs/takhtjamshid.crt"
    chmod 600 "$APP_DIR/certs/takhtjamshid.key"
    log_ok "Custom certificate installed in certs/."
elif [[ "$FORCE" -eq 1 || -n "$HOST_ARG" || ! -s "$APP_DIR/certs/takhtjamshid.crt" || ! -s "$APP_DIR/certs/takhtjamshid.key" ]]; then
    log_info "Generating self-signed TLS certificate for ${HOST_NAME}..."
    generate_self_signed_cert "$HOST_NAME" "$APP_DIR/certs"
    log_ok "Self-signed certificate generated."
fi

set_env_value "APP_URL" "\"https://${URL_HOST}\"" "$ENV_FILE"
set_env_value "NGINX_CONF" "default.conf" "$ENV_FILE"

log_info "Recreating web container with HTTPS configuration..."
docker compose --env-file "$ENV_FILE" up -d --force-recreate web
sleep 2
docker compose --env-file "$ENV_FILE" exec -T web nginx -t || {
    docker compose --env-file "$ENV_FILE" logs --tail=50 web || true
    die "پیکربندی Nginx نامعتبر است."
}
curl -kfsS --max-time 10 -o /dev/null "https://127.0.0.1/healthz" || {
    docker compose --env-file "$ENV_FILE" logs --tail=50 web || true
    die "سرویس وب روی HTTPS پاسخ نداد."
}

log_ok "HTTPS فعال شد: https://${HOST_NAME}/"
echo "  گواهی برای نصب روی کلاینت‌ها: ${APP_DIR}/certs/takhtjamshid.crt"
echo "  اثر انگشت گواهی:"
openssl x509 -in "$APP_DIR/certs/takhtjamshid.crt" -noout -fingerprint -sha256 | sed 's/^/    /'
