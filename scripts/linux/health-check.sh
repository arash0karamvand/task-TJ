#!/usr/bin/env bash
# بررسی سلامت و آماده‌سازی خودکار سامانه پس از بوت (توسط systemd timer اجرا می‌شود)
# استفاده: sudo bash scripts/linux/health-check.sh    (یا TAKHTJAMSHID_DIR=/opt/takhtjamshid)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"

APP_DIR="$(resolve_app_dir)"
cd "$APP_DIR"
ENV_FILE="$APP_DIR/.env"
LOG_FILE="/var/log/takhtjamshid-health.log"

hlog() {
    local line
    line="$(date '+%Y-%m-%d %H:%M:%S') $*"
    printf '%s\n' "$line"
    printf '%s\n' "$line" >> "$LOG_FILE" 2>/dev/null || true
}

[[ -f "$ENV_FILE" ]] || { hlog "ERROR: .env not found in $APP_DIR"; exit 1; }

# اطمینان از فعال بودن Docker
if command -v systemctl >/dev/null 2>&1; then
    systemctl start docker >/dev/null 2>&1 || true
fi

if ! command -v docker >/dev/null 2>&1; then
    hlog "ERROR: docker command not found"
    exit 1
fi

# اگر یکی از کانتینرها در حال اجرا/سالم نیست، استک را بالا بیاور
needs_start=0
for svc in app db web; do
    cid="$(docker compose --env-file "$ENV_FILE" ps -q "$svc" 2>/dev/null || true)"
    if [[ -z "$cid" ]]; then
        needs_start=1; break
    fi
    running="$(docker inspect -f '{{.State.Running}}' "$cid" 2>/dev/null || echo false)"
    health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo unknown)"
    if [[ "$running" != "true" || "$health" != "healthy" ]]; then
        needs_start=1; break
    fi
done

if [[ "$needs_start" -eq 1 ]]; then
    hlog "One or more services are down/unhealthy; running 'docker compose up -d'..."
    docker compose --env-file "$ENV_FILE" up -d >>"$LOG_FILE" 2>&1 || true
    if ! wait_for_stack 180; then
        hlog "ERROR: stack did not become healthy after 180s"
        docker compose --env-file "$ENV_FILE" ps >>"$LOG_FILE" 2>&1 || true
        exit 1
    fi
fi

APP_URL="$(env_get APP_URL "$ENV_FILE")"
if [[ -z "$APP_URL" ]]; then
    hlog "ERROR: APP_URL is empty in .env"
    exit 1
fi

ok=1
if [[ "$APP_URL" == https://* ]]; then
    code_health="$(curl -k -s -o /dev/null -w '%{http_code}' --max-time 10 https://127.0.0.1/healthz || true)"
    code_up="$(curl -k -s -o /dev/null -w '%{http_code}' --max-time 15 https://127.0.0.1/up || true)"
    code_spa="$(curl -k -s -o /dev/null -w '%{http_code}' --max-time 15 https://127.0.0.1/ || true)"
else
    code_health="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://127.0.0.1/healthz || true)"
    code_up="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 http://127.0.0.1/up || true)"
    code_spa="$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 http://127.0.0.1/ || true)"
fi

[[ "$code_health" == "200" ]] || { ok=0; hlog "WARN: /healthz returned ${code_health:-no-response}"; }
[[ "$code_up" == "200" ]] || { ok=0; hlog "WARN: /up returned ${code_up:-no-response}"; }
[[ "$code_spa" == "200" ]] || { ok=0; hlog "WARN: / returned ${code_spa:-no-response}"; }

if [[ "$ok" -eq 1 ]]; then
    hlog "OK: stack healthy (/healthz=200, /up=200, /=200) — ${APP_URL}"
    exit 0
fi

hlog "ERROR: health check failed; restarting web/app containers..."
docker compose --env-file "$ENV_FILE" restart web app >>"$LOG_FILE" 2>&1 || true
sleep 5
if ! wait_for_stack 180; then
    hlog "ERROR: stack still unhealthy after restart"
    exit 1
fi
hlog "WARN: containers were restarted; please verify manually."
exit 1
