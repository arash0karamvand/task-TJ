# راهنمای استقرار روی Linux (Ubuntu 24.04 + Docker + Nginx + MySQL)

این سند نصب کامل، یک‌مرحله‌ای و تولیدی سامانهٔ مدیریت تسک تخت جمشید را روی **Ubuntu Server 24.04 LTS** (و همچنین Debian 12) با معماری کانتینری توضیح می‌دهد. همهٔ سرویس‌ها در Docker Compose اجرا می‌شوند:

```
کاربر ──HTTPS 443──▶ web (Nginx container)
                        ├── / , /assets/*  → SPA بیلدشدهٔ React
                        ├── /healthz       → بررسی سلامت Nginx
                        ├── /up            → بررسی سلامت Laravel
                        └── /api/* ──FastCGI──▶ app (PHP-FPM 8.4 :9000)
                                                    └──▶ db (MySQL 8.4 :3306)
```

- فقط پورت‌های **80 و 443** کانتینر `web` به بیرون باز هستند؛ `app` و `db` فقط در شبکهٔ داخلی Docker دیده می‌شوند.
- داده‌ها در حجم‌های ماندگار Docker (`mysql_data`, `app_storage`, `app_logs`, `app_keys`) نگهداری می‌شوند و با به‌روزرسانی/بازسازی کانتینرها از بین نمی‌روند.
- حالت اجرا همیشه **production** است: `APP_ENV=production` و `APP_DEBUG=false`؛ هیچ حساب یا دادهٔ نمونه‌ای ساخته نمی‌شود و بخش «حساب‌های نمایشی» در صفحهٔ ورود وجود ندارد.
- در نخستین اجرا فقط نقش‌های سیستمی، ۶ دپارتمان و **تک حساب مدیرعامل** (با ایمیل/رمزی که هنگام نصب می‌دهید) ساخته می‌شود.

---

## ۱. پیش‌نیازها

- سرور **Ubuntu Server 24.04 LTS** (یا Debian 12) با دسترسی `root`/`sudo`.
- حداقل ۲ گیگابایت رم (پیشنهادی ۴ گیگابایت) و حداقل ۱۰ گیگابایت فضای خالی دیسک.
- IP ثابت یا نام میزبان برای سرور؛ آدرس نهایی روی ریشهٔ `/` و بدون نیاز به دامنه است.
- پورت‌های **80/tcp** و **443/tcp** در فایروال/شبکه باز باشند.
- دسترسی اینترنت روی سرور در زمان نصب (برای نصب Docker از مخزن رسمی و دریافت ایمیج‌های پایه/بسته‌های npm و Composer هنگام بیلد).
- بستهٔ انتشار: `release/takhtjamshid-linux.tar.gz` و فایل `takhtjamshid-linux.tar.gz.sha256`.

> ساخت بسته روی سیستم توسعه (مک/لینوکس):
> ```bash
> bash scripts/linux/build-release.sh
> ```

---

## ۲. نصب سریع (یک‌مرحله‌ای)

### گام ۱ — انتقال بسته به سرور

از سیستم خودتان (نمونه با `scp`):

```bash
scp release/takhtjamshid-linux.tar.gz release/takhtjamshid-linux.tar.gz.sha256 root@<SERVER-IP>:/root/
```

### گام ۲ — استخراج بسته روی سرور

```bash
sudo mkdir -p /opt/takhtjamshid
sudo tar -xzf /root/takhtjamshid-linux.tar.gz -C /opt/takhtjamshid
cd /opt/takhtjamshid
```

### گام ۳ — اجرای نصب‌کننده

```bash
sudo bash scripts/linux/install-all.sh \
  --hostname <SERVER-IP> \
  --owner-email <OWNER-EMAIL> \
  --owner-password '<STRONG-PASSWORD>'
```

- اگر `--owner-password` را ندهید و در ترمینال تعاملی باشید، از شما پرسیده می‌شود؛ اگر خالی بگذارید یک رمز قوی تولید می‌شود و در فایل اعتبارنامه ذخیره می‌گردد.
- اگر `--hostname` را ندهید، IP اصلی سرور به‌صورت خودکار تشخیص داده می‌شود.
- برای اجرای فقط HTTP (بدون گواهی self-signed): گزینهٔ `--no-https` را اضافه کنید.
- برای تست دمو (فقط محیط تستی، نه تولیدی): `--seed-demo` (حساب‌های نمونه با رمز `password` ساخته می‌شوند).
- گزینهٔ `--skip-docker-install` اگر Docker و افزونهٔ Compose از قبل نصب شده‌اند.
- گزینهٔ `--no-backup-schedule` برای فعال‌نکردن پشتیبان‌گیری روزانه (پیش‌فرض فعال است، ساعت ۰۳:۰۰ بامداد).

### نصب‌کننده به‌صورت خودکار چه می‌کند؟

1. نصب **Docker Engine** و افزونهٔ **Docker Compose** از مخزن رسمی Docker (در صورت نبود) و فعال‌سازی سرویس `docker` در بوت.
2. تولید رمزهای تصادفی قوی برای MySQL (کاربر برنامه و root) و `APP_KEY`، و ساخت فایل `/opt/takhtjamshid/.env` با دسترسی `600` (هیچ رمز پیش‌فرضی در کد نیست).
3. ساخت گواهی **TLS self-signed** برای IP/نام سرور در `/opt/takhtjamshid/certs/` (با SAN مناسب IP و localhost) و تنظیم Nginx برای HTTPS + ریدایرکت ۸۰ به ۴۴۳.
4. باز کردن پورت‌های ۸۰/۴۴۳ در UFW در صورت فعال بودن فایروال (در صورت غیرفعال بودن، فقط هشدار می‌دهد؛ خودبه‌خود UFW را فعال نمی‌کند تا دسترسی SSH قطع نشود).
5. بیلد ایمیج‌ها و اجرای کانتینرهای `app` (PHP-FPM 8.4)، `db` (MySQL 8.4) و `web` (Nginx) با `docker compose up -d --build`.
6. اجرای مهاجرت‌ها و سپس `php artisan app:init-production` برای ساخت نقش‌های سیستمی، دپارتمان‌ها و تک‌حساب مدیرعامل (بدون هیچ دادهٔ نمونه).
7. انتظار تا `healthy` شدن هر سه سرویس و بررسی پاسخ `/healthz` و `/up`.
8. ثبت تایمر systemd با نام `takhtjamshid-health.timer` برای بررسی سلامت پس از هر بوت و هر ۱۰ دقیقه (در صورت خرابی، استک را دوباره بالا می‌آورد و لاگ می‌نویسد).
9. ثبت پشتیبان‌گیری روزانهٔ خودکار (دیتابیس + پیوست‌ها + `.env`) در `/etc/cron.d/takhtjamshid-backup` با نگهداری ۱۴ روز، در `/var/backups/takhtjamshid`.
10. ذخیرهٔ آدرس، ایمیل/رمز مدیرعامل و رمزهای MySQL در `/root/takhtjamshid-credentials.txt` با دسترسی `600`.

### گام ۴ — اولین ورود

پس از پایان نصب، خروجی نصب آدرس سامانه را نشان می‌دهد؛ مثلاً:

```
https://<SERVER-IP>/
```

اعتبارنامه‌ها را ببینید:

```bash
sudo cat /root/takhtjamshid-credentials.txt
```

با ایمیل و رمز مدیرعامل وارد شوید. چون گواهی self-signed است، مرورگر در اولین بازدید هشدار امنیتی نشان می‌دهد؛ برای نصب گواهی روی کلاینت‌ها بخش [گواهی TLS و کلاینت‌ها](#۵-گواهی-tls-و-کلاینتها) را ببینید. پس از اولین ورود، رمز مدیرعامل را از صفحهٔ «پروفایل» تغییر دهید.

> کاربران واقعی (مدیران، کارمندان و ...) از صفحهٔ «کاربران و دپارتمان‌ها» توسط مدیرعامل ساخته می‌شوند.

---

## ۳. ساختار فایل‌ها روی سرور

| مسیر | توضیح |
| --- | --- |
| `/opt/takhtjamshid/` | ریشهٔ بسته (کد بک‌اند و فرانت‌اند، `docker-compose.yml`، اسکریپت‌ها) |
| `/opt/takhtjamshid/.env` | تنظیمات استقرار و رمزها (دسترسی `600`؛ در git و بسته نیست) |
| `/opt/takhtjamshid/certs/` | گواهی `takhtjamshid.crt` و کلید `takhtjamshid.key` |
| `/opt/takhtjamshid/frontend/nginx/default.conf` | کانفیگ Nginx برای HTTPS (و `http.conf` برای HTTP-only) |
| `/root/takhtjamshid-credentials.txt` | اعتبارنامه‌های نصب (دسترسی `600`) |
| `/var/backups/takhtjamshid/` | پشتیبان‌های روزانه (دیتابیس، پیوست‌ها، `.env`) |
| `/var/log/takhtjamshid-health.log` | لاگ بررسی سلامت و بوت |
| `/var/log/takhtjamshid-backup.log` | لاگ پشتیبان‌گیری روزانه |
| `/etc/cron.d/takhtjamshid-backup` | زمان‌بندی پشتیبان‌گیری |
| `/etc/systemd/system/takhtjamshid-health.{service,timer}` | بررسی سلامت پس از بوت و دوره‌ای |

فایل `.env` شامل این متغیرهاست (توسط نصب‌کننده ساخته می‌شود):

| متغیر | پیش‌فرض | توضیح |
| --- | --- | --- |
| `APP_URL` | `https://<SERVER-IP>` | آدرس عمومی سامانه |
| `BIND_IP` | `0.0.0.0` | IP شنود پورت‌های ۸۰/۴۴۳ |
| `HTTP_PORT` / `HTTPS_PORT` | `80` / `443` | پورت‌های میزبان |
| `NGINX_CONF` | `default.conf` | `default.conf` (HTTPS) یا `http.conf` (HTTP-only) |
| `APP_KEY` | تولید خودکار | کلید رمزنگاری Laravel (`base64:...`) |
| `MYSQL_DATABASE` / `MYSQL_USER` | `takhtjamshid` | نام دیتابیس و کاربر |
| `MYSQL_PASSWORD` / `MYSQL_ROOT_PASSWORD` | تولید خودکار | رمزهای قوی پایگاه‌داده |
| `LOG_CHANNEL` / `LOG_LEVEL` | `daily` / `warning` | لاگ Laravel |
| `RUN_MIGRATIONS` | `true` | اجرای مهاجرت‌ها هنگام بالا آمدن `app` |
| `AUTO_SEED` | `false` | درج دادهٔ دمو فقط با `true` صریح/دستی (در تولید `false` بماند) |
| `INITIAL_OWNER_NAME` | `مدیرعامل` | نام مدیرعامل اولیه |
| `INITIAL_OWNER_EMAIL` / `INITIAL_OWNER_PASSWORD` | — | ایمیل/رمز مدیرعامل اولیه (فقط در نخستین اجرا وقتی هنوز مدیرعامل وجود ندارد استفاده می‌شود) |

---

## ۴. اجرای خودکار پس از بوت

- سرویس `docker` با `systemctl enable` در بوت فعال می‌شود و هر سه کانتینر دارای `restart: unless-stopped` هستند؛ بنابراین بعد از هر بوت/ری‌استارت سرور، MySQL، PHP-FPM و Nginx به‌صورت خودکار بالا می‌آیند.
- علاوه بر آن، `takhtjamshid-health.timer` حدود ۹۰ ثانیه بعد از بوت و سپس هر ۱۰ دقیقه اجرا می‌شود:
  - اگر کانتینری در حال اجرا/سالم نبود، `docker compose up -d` را اجرا می‌کند.
  - مسیرهای `/healthz`، `/up` و `/` را بررسی و نتیجه را در `/var/log/takhtjamshid-health.log` ثبت می‌کند.
  - در صورت خرابی، کانتینرهای `web` و `app` را یک‌بار ری‌استارت می‌کند.

بررسی وضعیت:

```bash
systemctl status docker takhtjamshid-health.timer
systemctl list-timers takhtjamshid-health.timer
tail -n 30 /var/log/takhtjamshid-health.log
```

---

## ۵. گواهی TLS و کلاینت‌ها

به‌صورت پیش‌فرض یک گواهی self-signed با SAN شامل `DNS:localhost`، `IP:127.0.0.1` و IP/نام سرور ساخته می‌شود:

- گواهی: `/opt/takhtjamshid/certs/takhtjamshid.crt`
- کلید: `/opt/takhtjamshid/certs/takhtjamshid.key` (فقط root)

### نصب گواهی روی کلاینت‌های ویندوزی (حذف هشدار مرورگر)

فایل `takhtjamshid.crt` را از سرور بردارید و روی هر کلاینت یکی از روش‌های زیر را اجرا کنید:

```powershell
# PowerShell با دسترسی Administrator
Import-Certificate -FilePath .\takhtjamshid.crt -CertStoreLocation Cert:\LocalMachine\Root
```

یا روی فایل `.crt` دوبار کلیک کنید → Install Certificate → Local Machine → Place all certificates in **Trusted Root Certification Authorities**.

### نصب گواهی روی کلاینت‌های لینوکسی

```bash
sudo cp takhtjamshid.crt /usr/local/share/ca-certificates/takhtjamshid.crt
sudo update-ca-certificates
```

برای Firefox گواهی را از بخش Certificates → View Certificates → Authorities وارد کنید.

### گزینه‌های مدیریت HTTPS

```bash
# ساخت مجدد گواهی self-signed برای همان آدرس فعلی
sudo bash scripts/linux/setup-https.sh --force

# تغییر آدرس/ساخت گواهی برای IP یا نام جدید
sudo bash scripts/linux/setup-https.sh --hostname <NEW-IP-OR-HOST>

# استفاده از گواهی معتبر سازمانی/CA (fullchain + private key)
sudo bash scripts/linux/setup-https.sh --cert /path/fullchain.crt --key /path/privkey.key

# غیرفعال‌کردن HTTPS و اجرای فقط HTTP روی پورت ۸۰
sudo bash scripts/linux/setup-https.sh --disable
```

- در حالت HTTPS، پورت ۸۰ فقط `/healthz` را پاسخ می‌دهد و بقیهٔ درخواست‌ها را به HTTPS ریدایرکت می‌کند.
- گواهی فعلی و اثر انگشت آن:

```bash
openssl x509 -in /opt/takhtjamshid/certs/takhtjamshid.crt -noout -subject -issuer -dates -fingerprint -sha256
```

---

## ۶. عملیات روزمره

همهٔ دستورات را در پوشهٔ نصب اجرا کنید:

```bash
cd /opt/takhtjamshid
```

```bash
# وضعیت و سلامت کانتینرها
docker compose --env-file .env ps

# مشاهدهٔ لاگ‌ها
docker compose --env-file .env logs -f app
docker compose --env-file .env logs -f web
docker compose --env-file .env logs -f db

# بازراه‌اندازی سرویس‌ها
docker compose --env-file .env restart

# توقف استک (داده‌ها حفظ می‌شوند)
docker compose --env-file .env down

# هشدار: توقف و حذف کامل داده‌ها (دیتابیس و پیوست‌ها پاک می‌شوند)
# docker compose --env-file .env down -v

# اجرای دستورات Artisan
docker compose --env-file .env exec app php artisan about
docker compose --env-file .env exec app php artisan migrate:status
docker compose --env-file .env exec app php artisan optimize

# بررسی کانفیگ Nginx
docker compose --env-file .env exec web nginx -t

# اجرای دستی بررسی سلامت
sudo bash scripts/linux/health-check.sh
```

> پس از تغییر متغیرهای `.env`، دستور `docker compose --env-file .env up -d` را اجرا کنید تا کانتینرها با مقادیر جدید بازآفرینی شوند.

### سیدر دمو (فقط تست)

سیدرهای دمو در کد حفظ شده‌اند اما **هیچ‌گاه خودکار اجرا نمی‌شوند**. برای تست روی یک محیط آزمایشی (نه تولیدی):

```bash
cd /opt/takhtjamshid
docker compose --env-file .env exec -T app php artisan db:seed --force
```

حساب‌های نمونه با رمز `password` ساخته می‌شوند (جدول کامل در `README.md`). روی سرور تولیدی این کار را انجام ندهید؛ در صورت اجبار، `AUTO_SEED=false` را در `.env` نگه دارید.

---

## ۷. به‌روزرسانی نسخه

۱. بستهٔ جدید `takhtjamshid-linux.tar.gz` را به سرور منتقل کنید.
۲. بسته را روی همان پوشه استخراج کنید (فایل `.env` و پوشهٔ `certs/` و داده‌های Docker دست‌نخورده می‌مانند چون در بسته نیستند):

```bash
sudo tar -xzf /root/takhtjamshid-linux.tar.gz -C /opt/takhtjamshid
cd /opt/takhtjamshid
sudo bash scripts/linux/deploy-linux.sh --backup
```

اسکریپت `deploy-linux.sh` ابتدا (با `--backup`) پشتیبان می‌گیرد، ایمیج‌ها را بازسازی می‌کند، کانتینرها را با حجم‌های قبلی بالا می‌آورد، منتظر `healthy` شدن می‌ماند، مهاجرت‌ها و کش‌ها را به‌روز می‌کند و سلامت `/healthz` را بررسی می‌کند. گزینهٔ `--no-cache` برای بیلد کامل بدون کش Docker در دسترس است.

- رمز/حساب مدیرعامل بازنویسی نمی‌شود.
- داده‌های پایگاه‌داده و پیوست‌ها در حجم‌های Docker باقی می‌مانند.
- گواهی TLS فعلی حفظ می‌شود.

---

## ۸. پشتیبان‌گیری و بازیابی

### پشتیبان‌گیری دستی

```bash
cd /opt/takhtjamshid
sudo bash scripts/linux/backup-linux.sh
# خروجی در /var/backups/takhtjamshid/ :
#   db-YYYYMMDD-HHMMSS.sql.gz      (mysqldump فشرده)
#   storage-YYYYMMDD-HHMMSS.tar.gz (پیوست‌های تسک‌ها)
#   env-YYYYMMDD-HHMMSS.bak        (فایل .env شامل APP_KEY و رمزها؛ دسترسی 600)
```

- پشتیبان‌گیری روزانه به‌صورت پیش‌فرض در ساعت ۰۳:۰۰ اجرا می‌شود و فایل‌های قدیمی‌تر از ۱۴ روز پاک می‌شوند.
- تنظیم مجدد زمان‌بندی/محل/مدت نگهداری:

```bash
sudo bash scripts/linux/backup-linux.sh --schedule --output /var/backups/takhtjamshid --retention 30
```

- پیشنهاد می‌شود نسخه‌های پشتیبان به‌صورت دوره‌ای به محل دیگری (NAS/سرور دیگر) منتقل شوند.

### بازیابی

```bash
cd /opt/takhtjamshid
TS=YYYYMMDD-HHMMSS   # نام فایل‌های پشتیبان

# ۱) پایگاه‌داده
gunzip -c "/var/backups/takhtjamshid/db-${TS}.sql.gz" | \
  docker compose --env-file .env exec -T db sh -c \
  'export MYSQL_PWD="$MYSQL_PASSWORD"; exec mysql -u"$MYSQL_USER" "$MYSQL_DATABASE"'

# ۲) پیوست‌ها
cat "/var/backups/takhtjamshid/storage-${TS}.tar.gz" | \
  docker compose --env-file .env exec -T app tar xzf - -C /var/www/html/storage/app

# ۳) (در صورت نیاز) فایل .env
# cp "/var/backups/takhtjamshid/env-${TS}.bak" .env && chmod 600 .env

# ۴) بازراه‌اندازی برنامه
docker compose --env-file .env restart app web
```

> فایل `env-*.bak` شامل `APP_KEY` و رمزهای پایگاه‌داده است؛ آن را مانند `.env` محرمانه نگه دارید.

---

## ۹. عیب‌یابی

| نشانه | بررسی / راه‌حل |
| --- | --- |
| نصب Docker یا بیلد ایمیج شکست خورد | اتصال اینترنت سرور، دسترسی به `download.docker.com`، `registry-1.docker.io`، `registry.npmjs.org` و `repo.packagist.org` را بررسی کنید؛ `docker compose logs` را ببینید. |
| پورت ۸۰ یا ۴۴۳ اشغال است | `ss -ltnp \| grep -E ':80\|:443'`؛ سرویس مزاحم (Apache/Nginx میزبان) را متوقف کنید یا در `.env` مقدار `HTTP_PORT`/`HTTPS_PORT` را تغییر دهید و `BIND_IP` را تنظیم کنید. |
| کانتینر `web` بالا نمی‌آید | `docker compose --env-file .env ps` و `docker compose --env-file .env logs web`؛ مطمئن شوید `certs/takhtjamshid.crt` و `.key` وجود دارند (یا `setup-https.sh --force`). |
| خطای ۵۰۲ Bad Gateway | سلامت `app` را با `docker compose --env-file .env ps` و `logs app` بررسی کنید؛ معمولاً `app` هنوز `healthy` نشده یا مهاجرت خطا داده است. |
| خطای «No application encryption key» | در `.env` مقدار `APP_KEY` خالی/نامعتبر است؛ با `setup-https`/بازتولید یا `php artisan key:generate --show` مقدار جدید بگذارید (توجه: تغییر `APP_KEY` توکن‌های فعال را باطل می‌کند). |
| بیلد ایمیج `app` در مرحلهٔ `apk`/کامپایل افزونه‌ها کند یا قطع می‌شود | متغیر `ALPINE_MIRROR` در `.env` (پیش‌فرض `https://mirror.arvancloud.ir/alpine`) را تنظیم کنید؛ سپس `docker compose --env-file .env build --no-cache app`. |
| خطای اتصال به MySQL / «Access denied» | رمزهای `MYSQL_*` در `.env` باید با رمزی که هنگام ساخت اولین حجم `mysql_data` استفاده شده یکسان باشند. اگر حجم را تازه ساخته‌اید و رمز را عوض کرده‌اید، یا رمز قبلی را برگردانید یا داده را از پشتیبان بازیابی کنید. |
| خطای ۴۱۳ هنگام آپلود | سقف پیوست ۱۰ مگابایت است و Nginx/PHP روی ۱۲/۱۶ مگابایت تنظیم شده‌اند (`frontend/nginx/*.conf` و `backend/docker/php.ini`). برای تغییر، هر دو را هماهنگ کنید و `web`/`app` را بازسازی کنید. |
| هشدار گواهی در مرورگر | گواهی self-signed است؛ گواهی `certs/takhtjamshid.crt` را روی کلاینت نصب کنید یا از `setup-https.sh --cert/--key` با گواهی معتبر استفاده کنید. |
| صفحه سفید یا ۴۰۴ روی مسیرهای SPA | کانفیگ Nginx باید `try_files $uri $uri/ /index.html;` داشته باشد؛ `docker compose exec web nginx -t` و `cat frontend/nginx/default.conf`. |
| تغییرات کد دیده نمی‌شود | ایمیج‌ها immutable هستند؛ با `scripts/linux/deploy-linux.sh` (یا `docker compose up -d --build`) دوباره بیلد کنید. |
| بررسی کلی سلامت | `sudo bash scripts/linux/health-check.sh` و مشاهدهٔ `/var/log/takhtjamshid-health.log`. |
| بررسی کانفیگ Compose | `docker compose --env-file .env config` |

---

## ۱۰. چک‌لیست امنیتی پیش از بهره‌برداری

- [ ] رمزهای تصادفی MySQL و `APP_KEY` توسط نصب‌کننده ساخته شده و فایل `.env` دسترسی `600` دارد.
- [ ] فایل `/root/takhtjamshid-credentials.txt` فقط در دسترس root است و رمز مدیرعامل پس از اولین ورود تغییر کرده است.
- [ ] `APP_DEBUG=false` و `APP_ENV=production` است.
- [ ] `AUTO_SEED=false` است و هیچ حساب دمویی روی سرور تولیدی وجود ندارد.
- [ ] پورت `db` (3306) به بیرون منتشر نشده است (در `docker-compose.yml` بخش `db` دارای `ports` نیست).
- [ ] HTTPS فعال است (یا پشت پروکسی TLS معتبر سازمانی قرار دارد) و پورت ۸۰ به ۴۴۳ ریدایرکت می‌شود.
- [ ] فایروال سرور فقط پورت‌های لازم (SSH، ۸۰، ۴۴۳) را باز کرده است.
- [ ] پشتیبان‌گیری روزانه فعال است و یک بار **بازیابی آزمایشی** انجام شده است.
- [ ] نسخه‌های پشتیبان شامل `.env`/`APP_KEY` و دیتابیس در محل امن نگهداری و به بیرون منتقل می‌شوند.
- [ ] دسترسی SSH با کلید و محدود به IPهای مدیریتی برقرار است.
- [ ] فایل‌های `.env`، `certs/` و پشتیبان‌ها هرگز در مخزن کد یا کانال عمومی قرار نمی‌گیرند.

---

## ۱۱. راهنمای توسعه‌دهنده — ساخت بسته

```bash
# روی مک/لینوکس توسعه، از ریشهٔ پروژه:
bash scripts/linux/build-release.sh

# خروجی:
#   release/takhtjamshid-linux.tar.gz
#   release/takhtjamshid-linux.tar.gz.sha256
```

بستهٔ ساخته‌شده شامل `backend/` (بدون `vendor`، `.env` و تست‌ها)، `frontend/` (بدون `node_modules` و `dist`؛ ایمیج Docker خودش SPA را بیلد می‌کند)، `scripts/linux/`، `docs/`، `docker-compose.yml`، `.env.example` و `README.md` است. اسکریپت به‌صورت خودکار نبود فایل‌های حساس (`.env`، `archive/`، `release/`، `certs/` و ...) را در بسته بررسی می‌کند.

اسکریپت‌های موجود در `scripts/linux/`:

| اسکریپت | کاربرد |
| --- | --- |
| `install-all.sh` | نصب کامل سرور از صفر (Docker، MySQL، Nginx، HTTPS، مدیرعامل، بوت خودکار، بکاپ روزانه) |
| `deploy-linux.sh` | به‌روزرسانی نسخه با حفظ داده‌ها و `.env` |
| `setup-https.sh` | ساخت/تعویض/غیرفعال‌سازی گواهی TLS و HTTPS |
| `backup-linux.sh` | پشتیبان‌گیری دیتابیس + پیوست‌ها + `.env` و زمان‌بندی روزانه |
| `health-check.sh` | بررسی سلامت و بالا آوردن مجدد استک پس از بوت (systemd timer) |
| `build-release.sh` | ساخت بستهٔ انتشار `release/takhtjamshid-linux.tar.gz` |
| `_common.sh` | توابع مشترک (خواندن `.env`، تولید رمز/کلید، گواهی، انتظار healthy) |
