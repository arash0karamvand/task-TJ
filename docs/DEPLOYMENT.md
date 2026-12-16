# راهنمای استقرار تولیدی با Docker (Linux / Nginx / MySQL)

این سند استقرار سامانهٔ مدیریت تسک تخت جمشید با **Docker Compose** روی سرور لینوکسی را توضیح می‌دهد. برای نصب خودکار و یک‌مرحله‌ای روی Ubuntu 24.04 از اسکریپت `scripts/linux/install-all.sh` و راهنمای کامل [`LINUX.md`](LINUX.md) استفاده کنید؛ این سند مرجع معماری، اجرای دستی و عملیات روزمره است.

## ۱. معماری

```
کاربر ──HTTPS 443──▶ web (Nginx container)
                        ├── / , /assets/*  → SPA بیلدشده (React)
                        ├── /healthz       → بررسی سلامت Nginx
                        ├── /up            → بررسی سلامت Laravel
                        └── /api/* ──FastCGI──▶ app (PHP-FPM 8.4 :9000)
                                                    └──▶ db (MySQL 8.4 :3306)
```

| سرویس | ایمیج | توضیح |
| --- | --- | --- |
| `web` | `takhtjamshid-web` (Nginx) | SPA + پروکسی `/api` و `/up` به PHP-FPM؛ تنها سرویس دارای پورت منتشرشده (۸۰ و ۴۴۳) |
| `app` | `takhtjamshid-app` (PHP-FPM 8.4) | Laravel 12؛ در شروع، مهاجرت‌ها، راه‌اندازی اولیهٔ تولیدی و کش‌ها را اجرا می‌کند |
| `db` | `mysql:8.4` | MySQL 8.4 با `utf8mb4_unicode_ci`؛ پورت آن به بیرون منتشر نمی‌شود |

**حجم‌های ماندگار (Volumes):**

| حجم | مسیر در کانتینر | محتوا |
| --- | --- | --- |
| `takhtjamshid_mysql_data` | `/var/lib/mysql` | داده‌های پایگاه‌داده |
| `takhtjamshid_app_storage` | `/var/www/html/storage/app` | فایل‌های پیوست |
| `takhtjamshid_app_logs` | `/var/www/html/storage/logs` | لاگ‌های Laravel |
| `takhtjamshid_app_keys` | `/var/www/keys` | کلید `APP_KEY` در صورت خالی بودن در `.env` |

## ۲. پیش‌نیازها

- Docker Engine 24+ و افزونهٔ Docker Compose v2
- حداقل ۲ گیگابایت رم (پیشنهادی ۴ گیگابایت)
- پورت‌های آزاد ۸۰ و ۴۴۳ (یا تغییر `HTTP_PORT`/`HTTPS_PORT`)
- دسترسی شبکه به `download.docker.com` (در صورت نصب)، Docker Hub، npm و Packagist هنگام بیلد

```bash
docker --version
docker compose version
```

## ۳. استقرار دستی

ساده‌ترین روش، اجرای نصب‌کننده است (بخش [`LINUX.md`](LINUX.md)):

```bash
sudo bash scripts/linux/install-all.sh \
  --hostname <SERVER-IP> \
  --owner-email <OWNER-EMAIL> \
  --owner-password '<STRONG-PASSWORD>'
```

### اجرای دستی گام‌به‌گام

```bash
cd /opt/takhtjamshid

# ۱) ساخت فایل محیطی (نمونه را کپی و مقادیر را پر کنید)
cp .env.example .env
chmod 600 .env
# حداقل این مقادیر را تنظیم کنید:
#   APP_URL=https://<SERVER-IP> یا http://<SERVER-IP>
#   MYSQL_PASSWORD / MYSQL_ROOT_PASSWORD (رمزهای قوی)
#   INITIAL_OWNER_EMAIL / INITIAL_OWNER_PASSWORD (مدیرعامل اولیه)
#   NGINX_CONF=default.conf (HTTPS) یا http.conf (HTTP-only)
#   AUTO_SEED=false

# ۲) ساخت گواهی self-signed (در صورت استفاده از HTTPS)
bash scripts/linux/setup-https.sh --hostname <SERVER-IP>   # یا ساخت دستی در certs/

# ۳) بیلد و اجرا
docker compose --env-file .env up -d --build

# ۴) بررسی وضعیت و سلامت
docker compose --env-file .env ps
curl -kfsS https://127.0.0.1/healthz      # باید ok برگرداند (یا http://... در حالت HTTP-only)
curl -kfsS -o /dev/null -w '%{http_code}\n' https://127.0.0.1/up   # باید 200 باشد
```

سامانه روی `APP_URL` (پیش‌فرض `https://<SERVER-IP>/`) در دسترس است.

### چه چیزی در شروع کانتینر `app` اجرا می‌شود؟

اسکریپت `backend/docker/entrypoint.sh` به‌ترتیب:

1. پوشه‌های `storage` و `bootstrap/cache` را قابل نوشتن می‌کند.
2. اگر `APP_KEY` خالی باشد، کلیدی می‌سازد و در حجم `app_keys` نگه می‌دارد (در بازاستارت‌ها پایدار می‌ماند).
3. تا آماده شدن MySQL صبر می‌کند (حداکثر ۱۲۰ ثانیه).
4. در صورت `RUN_MIGRATIONS=true` دستور `php artisan migrate --force` را اجرا می‌کند.
5. اگر `AUTO_SEED=true` باشد و جدول `users` خالی باشد، سیدر دمو را اجرا می‌کند (**پیش‌فرض `false` و در تولید هرگز فعال نکنید**). در غیر این صورت اگر `INITIAL_OWNER_EMAIL` و `INITIAL_OWNER_PASSWORD` تنظیم شده باشند و هنوز مدیرعامل وجود نداشته باشد، دستور `php artisan app:init-production` اجرا می‌شود که فقط نقش‌های سیستمی، دپارتمان‌ها و **تک حساب مدیرعامل** را می‌سازد.
6. با `php artisan optimize` کش کانفیگ، رویدادها، مسیرها و ویوها را می‌سازد.
7. PHP-FPM را اجرا می‌کند.

> **مدیرعامل:** تنها یک حساب با نقش `owner` وجود دارد و از طریق API ساخته نمی‌شود. راه‌اندازی تولیدی آن را خودکار (با `INITIAL_OWNER_*`) یا با اجرای دستی دستور زیر روی پایگاه‌دادهٔ خالی انجام دهید:
> ```bash
> docker compose --env-file .env exec app php artisan app:init-production \
>   --name "مدیرعامل" --email <OWNER-EMAIL> --password '<STRONG-PASSWORD>'
> ```

### اولین ورود

- با ایمیل و رمزی که به‌عنوان مدیرعامل داده‌اید وارد شوید و رمز را از «پروفایل» تغییر دهید.
- سایر کاربران واقعی از صفحهٔ «کاربران و دپارتمان‌ها» ساخته می‌شوند.
- حساب‌های نمونهٔ دمو فقط در نسخهٔ آرشیو/تستی (`archive/demo-version/`) یا پس از اجرای دستی `db:seed --force` وجود دارند (رمز `password`).

## ۴. عملیات روزمره

```bash
cd /opt/takhtjamshid

# وضعیت و سلامت
docker compose --env-file .env ps

# لاگ‌ها (LOG_CHANNEL=daily؛ فایل‌ها در حجم app_logs و خروجی stderr هم دارد)
docker compose --env-file .env logs -f app
docker compose --env-file .env logs -f web
docker compose --env-file .env logs -f db

# بازراه‌اندازی
docker compose --env-file .env restart

# توقف (داده‌ها حفظ می‌شوند)
docker compose --env-file .env down

# توقف و حذف داده‌ها — هشدار: دیتابیس و پیوست‌ها پاک می‌شوند
# docker compose --env-file .env down -v

# دستورات Artisan
docker compose --env-file .env exec app php artisan about
docker compose --env-file .env exec app php artisan migrate:status
docker compose --env-file .env exec app php artisan optimize

# سیدر دمو (فقط محیط تستی)
docker compose --env-file .env exec -T app php artisan db:seed --force

# بررسی کانفیگ
docker compose --env-file .env config
docker compose --env-file .env exec web nginx -t
```

> پس از تغییر متغیرهای `.env`، دستور `docker compose --env-file .env up -d` را اجرا کنید تا کانتینرها با مقادیر جدید بازآفرینی شوند.

## ۵. HTTPS

- **حالت پیش‌فرض (توصیه‌شده):** گواهی self-signed در `certs/takhtjamshid.crt` و `.key` (توسط `install-all.sh` یا `scripts/linux/setup-https.sh` ساخته می‌شود)، کانفیگ `frontend/nginx/default.conf`، پورت ۸۰ فقط ریدایرکت به ۴۴۳ (به‌جز `/healthz`).
- **گواهی معتبر سازمانی/CA:**
  ```bash
  sudo bash scripts/linux/setup-https.sh --cert /path/fullchain.crt --key /path/privkey.key
  ```
- **HTTP-only (بدون TLS):** در `.env` مقدار `NGINX_CONF=http.conf` و `APP_URL=http://<SERVER-IP>` یا اجرای `sudo bash scripts/linux/setup-https.sh --disable`.
- در حالت HTTPS، Nginx پارامتر `HTTPS=on` را به PHP-FPM می‌دهد تا Laravel آدرس‌ها و کوکی‌ها را امن تولید کند.

## ۶. پشتیبان‌گیری و بازیابی

پشتیبان‌گیری خودکار با اسکریپت:

```bash
sudo bash scripts/linux/backup-linux.sh             # اجرای دستی
sudo bash scripts/linux/backup-linux.sh --schedule  # ثبت cron روزانه 03:00
```

خروجی‌ها در `/var/backups/takhtjamshid/`: `db-*.sql.gz`، `storage-*.tar.gz` و `env-*.bak` (نگهداری پیش‌فرض ۱۴ روز).

معادل دستی:

```bash
mkdir -p backups && chmod 700 backups
TS=$(date +%Y%m%d-%H%M%S)
docker compose --env-file .env exec -T db sh -c \
  'export MYSQL_PWD="$MYSQL_PASSWORD"; exec mysqldump -u"$MYSQL_USER" --single-transaction --quick --routines --triggers --no-tablespaces --default-character-set=utf8mb4 "$MYSQL_DATABASE"' \
  | gzip -9 > "backups/db-${TS}.sql.gz"
docker compose --env-file .env exec -T app tar czf - -C /var/www/html/storage/app . > "backups/storage-${TS}.tar.gz"
```

### بازیابی

```bash
TS=YYYYMMDD-HHMMSS
gunzip -c "backups/db-${TS}.sql.gz" | docker compose --env-file .env exec -T db sh -c \
  'export MYSQL_PWD="$MYSQL_PASSWORD"; exec mysql -u"$MYSQL_USER" "$MYSQL_DATABASE"'
cat "backups/storage-${TS}.tar.gz" | docker compose --env-file .env exec -T app tar xzf - -C /var/www/html/storage/app
docker compose --env-file .env restart app web
```

## ۷. به‌روزرسانی نسخه

```bash
# استخراج بستهٔ جدید روی همان پوشه (فایل .env و certs و حجم‌های داده حفظ می‌شوند)
sudo tar -xzf /root/takhtjamshid-linux.tar.gz -C /opt/takhtjamshid
cd /opt/takhtjamshid
sudo bash scripts/linux/deploy-linux.sh --backup
```

- مهاجرت‌های جدید هنگام شروع کانتینر `app` (و به‌صورت صریح در `deploy-linux.sh`) اجرا می‌شوند.
- داده‌های دیتابیس و پیوست‌ها در حجم‌ها باقی می‌مانند.
- برای بیلد کامل بدون کش: `docker compose --env-file .env build --no-cache && docker compose --env-file .env up -d`.

## ۸. عیب‌یابی

| نشانه | بررسی / راه‌حل |
| --- | --- |
| `web` بالا نمی‌آید یا ۵۰۲ می‌دهد | `docker compose --env-file .env ps`؛ سلامت `app` و لاگ‌های آن را بررسی کنید؛ `web` تا `healthy` شدن `app` منتظر می‌ماند. |
| `web` در HTTPS بالا نمی‌آید | وجود `certs/takhtjamshid.crt` و `.key` را بررسی کنید یا `sudo bash scripts/linux/setup-https.sh --force` را اجرا کنید. |
| خطای اتصال به پایگاه‌داده در لاگ `app` | رمزهای `MYSQL_*` در `.env` هماهنگ باشند. اگر حجم `mysql_data` با رمز دیگری ساخته شده، یا رمز قبلی را برگردانید یا از پشتیبان بازیابی کنید. |
| خطای ۴۱۳ هنگام آپلود فایل | حجم مجاز پیوست ۱۰ مگابایت است؛ سقف Nginx روی `12m` و `upload_max_filesize=12M`/`post_max_size=16M` تنظیم شده است. برای تغییر، همه را هماهنگ کنید. |
| خطای «No application encryption key» | مطمئن شوید حجم `app_keys` مانت است یا `APP_KEY` در `.env` تنظیم شده؛ سپس `docker compose --env-file .env up -d`. |
| خطای دسترسی نوشتن در `storage` | entrypoint مالکیت `storage` و `bootstrap/cache` را اصلاح می‌کند؛ در صورت مشکل `docker compose --env-file .env down && docker compose --env-file .env up -d`. |
| تغییرات کد دیده نمی‌شود | ایمیج‌ها immutable هستند؛ با `scripts/linux/deploy-linux.sh` دوباره بیلد کنید. |
| بررسی سلامت کلی | `sudo bash scripts/linux/health-check.sh` و `/var/log/takhtjamshid-health.log`. |

## ۹. چک‌لیست امنیتی پیش از بهره‌برداری

- [ ] `MYSQL_PASSWORD` و `MYSQL_ROOT_PASSWORD` قوی و غیرپیش‌فرض هستند.
- [ ] `APP_ENV=production` و `APP_DEBUG=false` است.
- [ ] `APP_URL` روی آدرس واقعی (ترجیحاً HTTPS) تنظیم شده است.
- [ ] `AUTO_SEED=false` است و هیچ حساب/دادهٔ نمونه‌ای روی سرور تولیدی وجود ندارد.
- [ ] پورت `db` به بیرون منتشر نشده است.
- [ ] فایل `.env` با دسترسی `600` نگهداری و در مخزن کد commit نمی‌شود.
- [ ] پشتیبان‌گیری خودکار فعال و بازیابی آزمایش شده است.
- [ ] فایروال سرور فقط پورت‌های ۸۰/۴۴۳ (و SSH مدیریتی) را باز می‌گذارد.
- [ ] کلید `APP_KEY` (حجم `app_keys` یا `.env`) و `certs/` در نسخه‌های پشتیبان امن نگهداری می‌شوند.
- [ ] گواهی TLS روی کلاینت‌ها نصب شده یا از گواهی معتبر CA استفاده شده است.
