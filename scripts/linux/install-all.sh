#!/usr/bin/env bash
# نصب کامل و یک‌مرحله‌ای سامانهٔ مدیریت تسک تخت جمشید روی Ubuntu 24.04 (Docker + Nginx + MySQL)
# استفاده:
#   sudo bash scripts/linux/install-all.sh \
#     --hostname <SERVER-IP> \
#     --owner-email <OWNER-EMAIL> \
#     --owner-password '<STRONG-PASSWORD>'
#
# گزینه‌ها:
#   --hostname <IP|HOST>       آدرس/IP سرور (پیش‌فرض: تشخیص خودکار IP)
#   --owner-name <NAME>        نام مدیرعامل (پیش‌فرض: مدیرعامل)
#   --owner-email <EMAIL>      ایمیل مدیرعامل (الزامی در حالت معمول)
#   --owner-password <PASS>    رمز مدیرعامل (حداقل ۸ کاراکتر؛ اگر ندهید تولید تصادفی می‌شود)
#   --no-https                 اجرا فقط روی HTTP (پورت ۸۰) به‌جای HTTPS داخلی
#   --seed-demo                فقط برای تست: درج داده‌های نمونه (حساب‌های دمو با رمز password)
#   --no-backup-schedule       فعال‌نکردن پشتیبان‌گیری روزانهٔ خودکار
#   --skip-docker-install      نصب Docker را رد کن (اگر از قبل نصب است)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"

HOSTNAME_ARG=""
OWNER_NAME="مدیرعامل"
OWNER_EMAIL=""
OWNER_PASSWORD=""
USE_HTTPS=1
SEED_DEMO=0
BACKUP_SCHEDULE=1
SKIP_DOCKER=0

usage() {
    sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        --hostname) HOSTNAME_ARG="${2:-}"; shift 2 ;;
        --owner-name) OWNER_NAME="${2:-}"; shift 2 ;;
        --owner-email) OWNER_EMAIL="${2:-}"; shift 2 ;;
        --owner-password) OWNER_PASSWORD="${2:-}"; shift 2 ;;
        --no-https) USE_HTTPS=0; shift ;;
        --seed-demo) SEED_DEMO=1; shift ;;
        --no-backup-schedule) BACKUP_SCHEDULE=0; shift ;;
        --skip-docker-install) SKIP_DOCKER=1; shift ;;
        -h|--help) usage; exit 0 ;;
        *) die "گزینهٔ ناشناخته: $1 (برای راهنما: --help)" ;;
    esac
done

APP_DIR="$(resolve_app_dir)"
cd "$APP_DIR"

install_base_packages() {
    log_info "Installing base packages (curl, openssl, ca-certificates, gnupg)..."
    DEBIAN_FRONTEND=noninteractive apt-get update -y
    DEBIAN_FRONTEND=noninteractive apt-get install -y ca-certificates curl openssl gnupg
}

install_docker() {
    if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
        log_ok "Docker and Docker Compose plugin are already installed."
        return 0
    fi
    [[ "$SKIP_DOCKER" -eq 1 ]] && die "--skip-docker-install داده شد اما Docker/Compose نصب نیست."

    log_info "Installing Docker Engine and Docker Compose plugin from Docker's official repository..."
    install_base_packages
    # shellcheck source=/dev/null
    . /etc/os-release
    local distro="${ID:-ubuntu}"
    local codename="${VERSION_CODENAME:-}"
    [[ -n "$codename" ]] || die "تشخیص نسخهٔ توزیع ممکن نشد (/etc/os-release)."
    if [[ "$distro" != "ubuntu" && "$distro" != "debian" ]]; then
        die "این اسکریپت برای Ubuntu/Debian نوشته شده است (توزیع شناسایی‌شده: $distro)."
    fi

    install -m 0755 -d /etc/apt/keyrings
    curl -fsSL "https://download.docker.com/linux/${distro}/gpg" -o /etc/apt/keyrings/docker.asc
    chmod a+r /etc/apt/keyrings/docker.asc
    local arch
    arch="$(dpkg --print-architecture)"
    printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/%s %s stable\n' \
        "$arch" "$distro" "$codename" > /etc/apt/sources.list.d/docker.list

    DEBIAN_FRONTEND=noninteractive apt-get update -y
    DEBIAN_FRONTEND=noninteractive apt-get install -y \
        docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

    systemctl enable --now docker
    systemctl enable --now containerd 2>/dev/null || true
    docker --version
    docker compose version
    log_ok "Docker installed and enabled at boot."
}

configure_firewall() {
    command -v ufw >/dev/null 2>&1 || return 0
    local status
    status="$(ufw status 2>/dev/null | head -n 1 || true)"
    if [[ "$status" != "Status: active" ]]; then
        log_warn "UFW is not active; skipping firewall rules. (Recommended: enable UFW and allow SSH, 80, 443.)"
        return 0
    fi
    log_info "UFW is active; allowing 80/tcp and 443/tcp..."
    ufw allow 80/tcp >/dev/null
    ufw allow 443/tcp >/dev/null
    log_ok "Firewall rules added (80, 443)."
}

# --- مقادیر پیش‌فرض / موجود در .env قبلی ---
EXISTING_HOST=""
if [[ -f "$APP_DIR/.env" ]]; then
    log_warn "فایل .env از قبل وجود دارد؛ رمزهای موجود حفظ و فایل پشتیبان گرفته می‌شود."
    cp -a "$APP_DIR/.env" "$APP_DIR/.env.bak.$(date +%Y%m%d-%H%M%S)"
    chmod 600 "$APP_DIR"/.env.bak.* 2>/dev/null || true
    MYSQL_PASSWORD="$(env_get MYSQL_PASSWORD "$APP_DIR/.env")"
    MYSQL_ROOT_PASSWORD="$(env_get MYSQL_ROOT_PASSWORD "$APP_DIR/.env")"
    APP_KEY="$(env_get APP_KEY "$APP_DIR/.env")"
    EXISTING_HOST="$(env_get APP_URL "$APP_DIR/.env")"
    if [[ -z "$OWNER_EMAIL" ]]; then OWNER_EMAIL="$(env_get INITIAL_OWNER_EMAIL "$APP_DIR/.env")"; fi
    if [[ -z "$OWNER_PASSWORD" ]]; then OWNER_PASSWORD="$(env_get INITIAL_OWNER_PASSWORD "$APP_DIR/.env")"; fi
    if [[ -z "$OWNER_NAME" || "$OWNER_NAME" == "مدیرعامل" ]]; then
        existing_owner_name="$(env_get INITIAL_OWNER_NAME "$APP_DIR/.env")"
        if [[ -n "$existing_owner_name" ]]; then OWNER_NAME="$existing_owner_name"; fi
    fi
fi

[[ -n "${MYSQL_PASSWORD:-}" && "$MYSQL_PASSWORD" != CHANGE_ME* ]] || MYSQL_PASSWORD="$(random_secret 32)"
[[ -n "${MYSQL_ROOT_PASSWORD:-}" && "$MYSQL_ROOT_PASSWORD" != CHANGE_ME* ]] || MYSQL_ROOT_PASSWORD="$(random_secret 32)"
[[ -n "${APP_KEY:-}" && "$APP_KEY" != base64:CHANGE* ]] || APP_KEY="$(generate_app_key)"

if [[ "$SEED_DEMO" -eq 1 ]]; then
    log_warn "حالت --seed-demo فعال است: حساب‌ها و داده‌های نمونهٔ دمو (رمز: password) ساخته می‌شوند. برای محیط واقعی این گزینه را نزنید."
    OWNER_EMAIL=""
    OWNER_PASSWORD=""
    OWNER_NAME="مدیرعامل"
else
    if [[ -z "$OWNER_EMAIL" || "$OWNER_EMAIL" == CHANGE_ME* ]]; then
        if [[ -t 0 ]]; then
            read -r -p "ایمیل مدیرعامل: " OWNER_EMAIL
        else
            die "ایمیل مدیرعامل الزامی است: --owner-email <OWNER-EMAIL>"
        fi
    fi
    [[ "$OWNER_EMAIL" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]] || die "ایمیل مدیرعامل معتبر نیست: $OWNER_EMAIL"
    if [[ -z "$OWNER_PASSWORD" || "$OWNER_PASSWORD" == CHANGE_ME* ]]; then
        if [[ -t 0 ]]; then
            read -r -s -p "رمز مدیرعامل (حداقل ۸ کاراکتر؛ خالی = تولید خودکار): " OWNER_PASSWORD; echo
            if [[ -z "$OWNER_PASSWORD" ]]; then
                OWNER_PASSWORD="$(random_secret 20)"
                log_info "رمز تصادفی مدیرعامل تولید شد و در فایل اعتبارنامه ذخیره می‌شود."
            fi
        else
            OWNER_PASSWORD="$(random_secret 20)"
            log_info "رمز تصادفی مدیرعامل تولید شد و در فایل اعتبارنامه ذخیره می‌شود."
        fi
    fi
    if (( ${#OWNER_PASSWORD} < 8 )); then
        die "رمز مدیرعامل باید حداقل ۸ کاراکتر باشد."
    fi
fi

# --- تشخیص هاست/آدرس ---
if [[ -z "$HOSTNAME_ARG" && -n "$EXISTING_HOST" ]]; then
    # استخراج host از APP_URL قبلی
    tmp="${EXISTING_HOST#*://}"
    tmp="${tmp%%/*}"
    tmp="${tmp%%:*}"
    if [[ "$EXISTING_HOST" =~ ^https?://\[([^]]+)\] ]]; then
        tmp="${BASH_REMATCH[1]}"
    fi
    HOSTNAME_ARG="$tmp"
fi
[[ -n "$HOSTNAME_ARG" ]] || HOSTNAME_ARG="$(detect_host_ip)"
[[ -n "$HOSTNAME_ARG" ]] || die "IP/نام سرور تشخیص داده نشد؛ با --hostname مشخص کنید."
URL_HOST="$(url_host "$HOSTNAME_ARG")"
if [[ "$USE_HTTPS" -eq 1 ]]; then
    APP_URL="https://${URL_HOST}"
    NGINX_CONF="default.conf"
else
    APP_URL="http://${URL_HOST}"
    NGINX_CONF="http.conf"
fi

# --- آماده‌سازی Docker ---
install_docker

# --- ساخت گواهی self-signed ---
mkdir -p "$APP_DIR/certs"
if [[ "$USE_HTTPS" -eq 1 ]]; then
    if [[ ! -s "$APP_DIR/certs/takhtjamshid.crt" || ! -s "$APP_DIR/certs/takhtjamshid.key" ]]; then
        log_info "Generating self-signed TLS certificate for ${HOSTNAME_ARG}..."
        generate_self_signed_cert "$HOSTNAME_ARG" "$APP_DIR/certs"
    else
        log_ok "Existing TLS certificate found in certs/."
    fi
else
    log_warn "HTTPS غیرفعال است؛ سامانه فقط روی HTTP سرو می‌شود."
fi

# --- نوشتن .env ---
log_info "Writing $APP_DIR/.env ..."
cat > "$APP_DIR/.env" <<EOF
# ساخته‌شده توسط scripts/linux/install-all.sh — $(date -Iseconds)
APP_NAME="سامانه مدیریت تسک تخت جمشید"
APP_ENV=production
APP_DEBUG=false
APP_URL="$(env_escape "$APP_URL")"
BIND_IP=0.0.0.0
HTTP_PORT=80
HTTPS_PORT=443
NGINX_CONF=${NGINX_CONF}
LOG_CHANNEL=daily
LOG_LEVEL=warning
APP_KEY="$(env_escape "$APP_KEY")"
MYSQL_DATABASE=takhtjamshid
MYSQL_USER=takhtjamshid
MYSQL_PASSWORD="$(env_escape "$MYSQL_PASSWORD")"
MYSQL_ROOT_PASSWORD="$(env_escape "$MYSQL_ROOT_PASSWORD")"
RUN_MIGRATIONS=true
AUTO_SEED=$( [[ "$SEED_DEMO" -eq 1 ]] && echo true || echo false )
INITIAL_OWNER_NAME="$(env_escape "$OWNER_NAME")"
INITIAL_OWNER_EMAIL="$(env_escape "$OWNER_EMAIL")"
INITIAL_OWNER_PASSWORD="$(env_escape "$OWNER_PASSWORD")"
EOF
chmod 600 "$APP_DIR/.env"

configure_firewall

# --- بیلد و اجرای استک ---
log_info "Building and starting containers (this may take several minutes on first run)..."
cd "$APP_DIR"
docker compose --env-file "$APP_DIR/.env" up -d --build

log_info "Waiting for containers to become healthy..."
if ! wait_for_stack 600; then
    log_warn "Stack did not become healthy in time. Showing diagnostics:"
    docker compose ps || true
    docker compose logs --tail=80 app db web || true
    die "راه‌اندازی ناموفق بود؛ لاگ‌های بالا را بررسی کنید."
fi

# --- بررسی سلامت سرویس‌ها ---
if [[ "$USE_HTTPS" -eq 1 ]]; then
    HEALTH_URL="https://127.0.0.1/healthz"
    curl -kfsS --max-time 10 "$HEALTH_URL" >/dev/null || die "بررسی /healthz روی HTTPS ناموفق بود."
    curl -kfsS --max-time 10 -o /dev/null "https://127.0.0.1/up" || log_warn "بررسی /up ناموفق بود."
else
    curl -fsS --max-time 10 "http://127.0.0.1/healthz" >/dev/null || die "بررسی /healthz ناموفق بود."
    curl -fsS --max-time 10 -o /dev/null "http://127.0.0.1/up" || log_warn "بررسی /up ناموفق بود."
fi
log_ok "Web stack is healthy."

# یک بار ورود/گرم‌کردن SPA
curl -kfsS --max-time 10 -o /dev/null "$APP_URL/" || true

# --- ذخیرهٔ اعتبارنامه‌ها ---
CRED_FILE="/root/takhtjamshid-credentials.txt"
{
    echo "سامانهٔ مدیریت تسک تخت جمشید — اعتبارنامه‌های نصب"
    echo "تاریخ نصب: $(date -Iseconds)"
    echo "آدرس سامانه: $APP_URL"
    echo "پوشهٔ نصب: $APP_DIR"
    echo
    if [[ "$SEED_DEMO" -eq 1 ]]; then
        echo "حالت دمو: حساب‌های نمونه ساخته شده‌اند (رمز همه: password)"
        echo "ایمیل مدیرعامل دمو: owner@takhtjamshid.ir"
    else
        echo "حساب مدیرعامل:"
        echo "  نام: $OWNER_NAME"
        echo "  ایمیل: $OWNER_EMAIL"
        echo "  رمز: $OWNER_PASSWORD"
    fi
    echo
    echo "پایگاه‌داده MySQL (فقط داخل شبکهٔ Docker):"
    echo "  نام دیتابیس: takhtjamshid"
    echo "  کاربر: takhtjamshid"
    echo "  رمز کاربر: $MYSQL_PASSWORD"
    echo "  رمز root: $MYSQL_ROOT_PASSWORD"
    if [[ "$USE_HTTPS" -eq 1 ]]; then
        echo
        echo "گواهی TLS (self-signed):"
        echo "  فایل گواهی: $APP_DIR/certs/takhtjamshid.crt"
        echo "  فایل کلید: $APP_DIR/certs/takhtjamshid.key"
    fi
    echo
    echo "پس از اولین ورود، رمز مدیرعامل را از صفحهٔ «پروفایل» تغییر دهید."
    echo "این فایل حاوی اطلاعات حساس است و باید فقط در اختیار مدیر سرور باشد."
} > "$CRED_FILE"
chmod 600 "$CRED_FILE"

# --- سرویس/تایمر سلامت و اجرای خودکار پس از بوت ---
log_info "Installing boot health-check systemd timer..."
cat > /etc/systemd/system/takhtjamshid-health.service <<EOF
[Unit]
Description=Takht Jamshid task manager health check
After=docker.service network-online.target
Wants=docker.service network-online.target

[Service]
Type=oneshot
Environment=TAKHTJAMSHID_DIR=${APP_DIR}
ExecStart=/bin/bash ${APP_DIR}/scripts/linux/health-check.sh
EOF

cat > /etc/systemd/system/takhtjamshid-health.timer <<'EOF'
[Unit]
Description=Run Takht Jamshid health check after boot and periodically

[Timer]
OnBootSec=90s
OnUnitActiveSec=10min
AccuracySec=30s
Persistent=true
Unit=takhtjamshid-health.service

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable takhtjamshid-health.timer >/dev/null
systemctl start takhtjamshid-health.timer
systemctl enable docker >/dev/null 2>&1 || true

# --- زمان‌بندی پشتیبان‌گیری روزانه ---
if [[ "$BACKUP_SCHEDULE" -eq 1 ]]; then
    log_info "Installing daily backup schedule (03:00) ..."
    mkdir -p /var/backups/takhtjamshid
    cat > /etc/cron.d/takhtjamshid-backup <<EOF
# پشتیبان‌گیری روزانهٔ خودکار سامانهٔ مدیریت تسک تخت جمشید — ساعت ۰۳:۰۰ بامداد به وقت سرور
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
0 3 * * * root TAKHTJAMSHID_DIR=${APP_DIR} /bin/bash ${APP_DIR}/scripts/linux/backup-linux.sh >> /var/log/takhtjamshid-backup.log 2>&1
EOF
    chmod 644 /etc/cron.d/takhtjamshid-backup
    command -v systemctl >/dev/null 2>&1 && systemctl reload cron 2>/dev/null || systemctl reload cronie 2>/dev/null || true
fi

echo
log_ok "نصب کامل شد."
echo "  آدرس سامانه: ${APP_URL}"
echo "  اعتبارنامه‌ها: ${CRED_FILE} (دسترسی 600)"
if [[ "$USE_HTTPS" -eq 1 ]]; then
    echo "  گواهی TLS برای نصب روی کلاینت‌ها: ${APP_DIR}/certs/takhtjamshid.crt"
fi
echo "  وضعیت: docker compose ps  (در ${APP_DIR})"
echo "  مستندات: ${APP_DIR}/docs/LINUX.md"
if [[ "$SEED_DEMO" -eq 1 ]]; then
    echo "  دمو: ورود با owner@takhtjamshid.ir / password"
else
    echo "  ورود اولیه: ${OWNER_EMAIL} (رمز در فایل اعتبارنامه‌ها)"
fi
