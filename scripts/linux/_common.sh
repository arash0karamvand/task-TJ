#!/usr/bin/env bash
# توابع مشترک اسکریپت‌های لینوکس — سامانهٔ مدیریت تسک تخت جمشید
# این فایل به‌صورت source توسط سایر اسکریپت‌ها استفاده می‌شود.

set -euo pipefail

if [[ -t 1 ]]; then
    C_RESET=$'\033[0m'; C_INFO=$'\033[1;34m'; C_OK=$'\033[1;32m'; C_WARN=$'\033[1;33m'; C_ERR=$'\033[1;31m'
else
    C_RESET=''; C_INFO=''; C_OK=''; C_WARN=''; C_ERR=''
fi

log_info() { printf '%s[info]%s %s\n' "$C_INFO" "$C_RESET" "$*"; }
log_ok()   { printf '%s[ok]%s   %s\n' "$C_OK" "$C_RESET" "$*"; }
log_warn() { printf '%s[warn]%s %s\n' "$C_WARN" "$C_RESET" "$*" >&2; }
die()      { printf '%s[خطا]%s %s\n' "$C_ERR" "$C_RESET" "$*" >&2; exit 1; }

require_root() {
    if [[ "${EUID:-$(id -u)}" -ne 0 ]]; then
        die "این اسکریپت باید با دسترسی root اجرا شود (مثلاً: sudo bash $0 ...)"
    fi
}

# پوشهٔ ریشهٔ پروژه/بسته (پوشه‌ای که docker-compose.yml در آن است)
resolve_app_dir() {
    local script_dir
    script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    local candidate="${TAKHTJAMSHID_DIR:-$(cd "$script_dir/../.." && pwd)}"
    if [[ ! -f "$candidate/docker-compose.yml" ]]; then
        die "فایل docker-compose.yml در $candidate پیدا نشد. اسکریپت را از داخل بستهٔ استخراج‌شده اجرا کنید (یا TAKHTJAMSHID_DIR را تنظیم کنید)."
    fi
    cd "$candidate"
    pwd
}

env_get() {
    local key="$1" file="${2:-.env}"
    [[ -f "$file" ]] || return 0
    local line
    line="$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n 1 || true)"
    [[ -n "$line" ]] || return 0
    local value="${line#*=}"
    value="${value%$'\r'}"
    # حذف کوتیشن‌های ابتدا/انتها
    if [[ "$value" == \"*\" && "$value" == *\" ]]; then
        value="${value:1:${#value}-2}"
    elif [[ "$value" == \'*\' && "$value" == *\' ]]; then
        value="${value:1:${#value}-2}"
    fi
    printf '%s' "$value"
}

# escape برای مقدار داخل کوتیشن دوتایی در .env
env_escape() {
    printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/\$/\\$/g' -e 's/`/\\`/g'
}

# جایگزینی/درج مقدار یک کلید در فایل .env (مقدار باید از قبل با env_escape آماده شود)
set_env_value() {
    local key="$1" value="$2" file="${3:-.env}"
    local tmp="${file}.tmp"
    awk -v k="$key" -v v="$value" '
        BEGIN { found = 0 }
        index($0, k "=") == 1 && !found { print k "=" v; found = 1; next }
        { print }
        END { if (!found) print k "=" v }
    ' "$file" > "$tmp"
    mv "$tmp" "$file"
    chmod 600 "$file"
}

random_secret() {
    local length="${1:-32}"
    openssl rand -base64 48 | tr -dc 'A-Za-z0-9' | head -c "$length"
}

generate_app_key() {
    printf 'base64:%s' "$(openssl rand -base64 32 | tr -d '\n')"
}

url_host() {
    # خروجی مناسب برای قرار گرفتن در URL (پشتیبانی از IPv6)
    local host="$1"
    if [[ "$host" == *:* && "$host" != \[* ]]; then
        printf '[%s]' "$host"
    else
        printf '%s' "$host"
    fi
}

detect_host_ip() {
    local ip=""
    ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
    if [[ -z "$ip" ]]; then
        ip="$(ip route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1); exit}}' || true)"
    fi
    printf '%s' "$ip"
}

generate_self_signed_cert() {
    local host="$1" cert_dir="$2"
    local clean_host="${host#[}"; clean_host="${clean_host%]}"
    mkdir -p "$cert_dir"
    local san="DNS:localhost,IP:127.0.0.1"
    if [[ "$clean_host" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        san+=",IP:${clean_host}"
    elif [[ "$clean_host" == *:* ]]; then
        san+=",IP:${clean_host}"
    else
        san+=",DNS:${clean_host}"
    fi
    openssl req -x509 -nodes -newkey rsa:2048 -sha256 -days 825 \
        -keyout "$cert_dir/takhtjamshid.key" \
        -out "$cert_dir/takhtjamshid.crt" \
        -subj "/CN=${clean_host}" \
        -addext "subjectAltName=${san}" >/dev/null 2>&1
    chmod 600 "$cert_dir/takhtjamshid.key"
    chmod 644 "$cert_dir/takhtjamshid.crt"
}

# منتظر healthy شدن هر سه سرویس app/db/web
wait_for_stack() {
    local timeout="${1:-600}"
    local elapsed=0
    local app_dir="${APP_DIR:-$PWD}"
    cd "$app_dir"
    while (( elapsed < timeout )); do
        local all_ok=1
        local svc cid status
        for svc in app db web; do
            cid="$(docker compose ps -q "$svc" 2>/dev/null || true)"
            if [[ -z "$cid" ]]; then
                all_ok=0
                break
            fi
            status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo unknown)"
            if [[ "$status" != "healthy" ]]; then
                all_ok=0
                break
            fi
        done
        if (( all_ok == 1 )); then
            return 0
        fi
        sleep 5
        elapsed=$((elapsed + 5))
    done
    return 1
}

require_root
