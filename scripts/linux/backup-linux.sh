#!/usr/bin/env bash
# پشتیبان‌گیری از پایگاه‌داده MySQL، پیوست‌ها و فایل .env — سامانهٔ مدیریت تسک تخت جمشید
# استفاده:
#   sudo bash scripts/linux/backup-linux.sh
#   sudo bash scripts/linux/backup-linux.sh --schedule        # ثبت cron روزانه (03:00)
#   sudo bash scripts/linux/backup-linux.sh --output /path --retention 30

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=/dev/null
source "$SCRIPT_DIR/_common.sh"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/takhtjamshid}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
SCHEDULE=0

while [[ $# -gt 0 ]]; do
    case "$1" in
        --output) BACKUP_DIR="${2:-}"; shift 2 ;;
        --retention) RETENTION_DAYS="${2:-14}"; shift 2 ;;
        --schedule) SCHEDULE=1; shift ;;
        -h|--help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) die "گزینهٔ ناشناخته: $1" ;;
    esac
done

APP_DIR="$(resolve_app_dir)"
cd "$APP_DIR"
ENV_FILE="$APP_DIR/.env"
[[ -f "$ENV_FILE" ]] || die "فایل .env پیدا نشد."

if [[ "$SCHEDULE" -eq 1 ]]; then
    mkdir -p "$BACKUP_DIR"
    cat > /etc/cron.d/takhtjamshid-backup <<EOF
# پشتیبان‌گیری روزانهٔ خودکار سامانهٔ مدیریت تسک تخت جمشید — ساعت ۰۳:۰۰ بامداد به وقت سرور
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
0 3 * * * root TAKHTJAMSHID_DIR=${APP_DIR} BACKUP_DIR=${BACKUP_DIR} RETENTION_DAYS=${RETENTION_DAYS} /bin/bash ${APP_DIR}/scripts/linux/backup-linux.sh >> /var/log/takhtjamshid-backup.log 2>&1
EOF
    chmod 644 /etc/cron.d/takhtjamshid-backup
    systemctl reload cron 2>/dev/null || systemctl reload cronie 2>/dev/null || true
    log_ok "پشتیبان‌گیری روزانه (03:00) در /etc/cron.d/takhtjamshid-backup ثبت شد."
    exit 0
fi

# کانتینرها باید در حال اجرا باشند
DB_CID="$(docker compose --env-file "$ENV_FILE" ps -q db 2>/dev/null || true)"
[[ -n "$DB_CID" ]] || die "کانتینر پایگاه‌داده در حال اجرا نیست (docker compose up -d)."

# امکان تنظیم از طریق متغیر محیطی cron
BACKUP_DIR="${BACKUP_DIR:-/var/backups/takhtjamshid}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

TS="$(date +%Y%m%d-%H%M%S)"
DB_FILE="${BACKUP_DIR}/db-${TS}.sql.gz"
STORAGE_FILE="${BACKUP_DIR}/storage-${TS}.tar.gz"
ENV_BACKUP="${BACKUP_DIR}/env-${TS}.bak"

log_info "Backing up MySQL database..."
docker compose --env-file "$ENV_FILE" exec -T db sh -c \
    'export MYSQL_PWD="$MYSQL_PASSWORD"; exec mysqldump -u"$MYSQL_USER" --single-transaction --quick --routines --triggers --no-tablespaces --default-character-set=utf8mb4 "$MYSQL_DATABASE"' \
    | gzip -9 > "$DB_FILE"
[[ -s "$DB_FILE" ]] || die "فایل پشتیبان پایگاه‌داده خالی است."

log_info "Backing up uploaded files..."
docker compose --env-file "$ENV_FILE" exec -T app tar czf - -C /var/www/html/storage/app . > "$STORAGE_FILE"
[[ -s "$STORAGE_FILE" ]] || die "فایل پشتیبان پیوست‌ها خالی است."

cp -f "$ENV_FILE" "$ENV_BACKUP"
chmod 600 "$ENV_BACKUP"
chmod 600 "$DB_FILE"
chmod 600 "$STORAGE_FILE"

# حذف پشتیبان‌های قدیمی‌تر از دورهٔ نگهداری
find "$BACKUP_DIR" -maxdepth 1 -type f \
    \( -name 'db-*.sql.gz' -o -name 'storage-*.tar.gz' -o -name 'env-*.bak' \) \
    -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true

log_ok "پشتیبان‌گیری کامل شد (${BACKUP_DIR}):"
ls -lh "$DB_FILE" "$STORAGE_FILE" "$ENV_BACKUP"
