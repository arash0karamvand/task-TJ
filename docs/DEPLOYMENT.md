# راهنمای استقرار تولیدی — سامانهٔ مدیریت تسک تخت جمشید

این سند استقرار سامانه با Docker Compose روی سرور لینوکسی (یا هر میزبان دارای Docker) را به‌صورت گام‌به‌گام توضیح می‌دهد.

> اگر می‌خواهید سامانه را روی XAMPP (Apache + MySQL/MariaDB + PHP) اجرا کنید، از راهنمای [`XAMPP.md`](XAMPP.md) استفاده کنید؛ اسکریپت `scripts/deploy-xampp.sh` این کار را به‌صورت خودکار انجام می‌دهد.

## ۱. معماری استقرار

```
کاربر ──HTTPS/HTTP──▶ web (Nginx :80)
                        ├── /            → فایل‌های استاتیک SPA (React build)
                        ├── /assets/*    → کش یک‌ساله (immutable)
                        ├── /healthz     → بررسی سلامت Nginx
                        └── /api/* ──FastCGI──▶ app (PHP-FPM 8.4 :9000)
                                                    └──▶ db (MySQL 8.4 :3306)
```

| سرویس | ایمیج | توضیح |
| --- | --- | --- |
| `web` | `takhtjamshid-web` (Nginx) | SPA ساخته‌شده + پروکسی `/api` به PHP-FPM؛ تنها سرویسی که پورتش به بیرون باز است |
| `app` | `takhtjamshid-app` (PHP-FPM 8.4) | Laravel 12؛ در شروع، مهاجرت‌ها، درج اولیه و کش‌ها را اجرا می‌کند |
| `db` | `mysql:8.4` | پایگاه‌داده با کاراکترست `utf8mb4`؛ پورت آن به بیرون منتشر نمی‌شود |

**حجم‌های ماندگار (Volumes):**

| حجم | مسیر در کانتینر | محتوا |
| --- | --- | --- |
| `takhtjamshid_mysql_data` | `/var/lib/mysql` | داده‌های پایگاه‌داده |
| `takhtjamshid_app_storage` | `/var/www/html/storage/app` | فایل‌های پیوست تسک‌ها |
| `takhtjamshid_app_logs` | `/var/www/html/storage/logs` | لاگ‌های Laravel (در حالت پیش‌فرض روی stderr هم می‌آید) |
| `takhtjamshid_app_keys` | `/var/www/keys` | کلید `APP_KEY` تولیدشده (اگر در `.env` خالی باشد) |

## ۲. پیش‌نیازها

- سرور با Docker Engine نسخهٔ ۲۴ یا بالاتر و افزونهٔ Docker Compose نسخهٔ ۲
- حداقل ۱ گیگابایت رم (پیشنهادی: ۲ گیگابایت)
- پورت آزاد (پیش‌فرض `8080`) یا دامنه با پروکسی معکوس TLS
- دسترسی شبکه به رجیستری‌های Docker (`docker.io`, `registry.npmjs.org`, `hub.docker.com`) هنگام بیلد

بررسی نصب:

```bash
docker --version
docker compose version
```

## ۳. استقرار گام‌به‌گام

```bash
# ۱) قرار دادن کد پروژه روی سرور (مثلاً /opt/takhtjamshid)
cd /opt/takhtjamshid

# ۲) ساخت فایل محیطی استقرار
cp .env.example .env

# ۳) ویرایش .env
#    - MYSQL_PASSWORD و MYSQL_ROOT_PASSWORD را به رمزهای قوی تغییر دهید
#    - APP_URL را روی آدرس واقعی سامانه بگذارید (مثلاً https://tasks.example.ir)
#    - APP_KEY را می‌توانید خالی بگذارید تا خودکار ساخته شود
#    - برای محیط واقعی بدون دادهٔ نمونه: AUTO_SEED=false
nano .env

# ۴) ساخت ایمیج‌ها و اجرا
docker compose up -d --build

# ۵) بررسی وضعیت و سلامت
docker compose ps
curl -fsS http://127.0.0.1:8080/healthz   # باید ok برگرداند
```

سامانه روی `http://<آدرس-سرور>:<APP_PORT>` در دسترس است.

### چه چیزی در شروع کانتینر `app` اجرا می‌شود؟

اسکریپت `backend/docker/entrypoint.sh` به‌ترتیب:

1. پوشه‌های `storage` و `bootstrap/cache` را قابل نوشتن می‌کند.
2. اگر `APP_KEY` خالی باشد، کلیدی می‌سازد و در حجم `app_keys` نگه می‌دارد (در بازاستارت‌ها پایدار می‌ماند).
3. تا آماده شدن MySQL صبر می‌کند (حداکثر ۱۲۰ ثانیه).
4. در صورت `RUN_MIGRATIONS=true` دستور `php artisan migrate --force` را اجرا می‌کند.
5. اگر `AUTO_SEED=true` باشد و جدول `users` خالی باشد، `php artisan db:seed --force` را اجرا می‌کند. **روی پایگاه‌دادهٔ دارای کاربر، بذرکاری انجام نمی‌شود** تا رمزهای تغییریافته بازنویسی نشوند.
6. با `php artisan optimize` کش کانفیگ، رویدادها، مسیرها و ویوها را می‌سازد.
7. PHP-FPM را اجرا می‌کند.

### اولین ورود

- اگر `AUTO_SEED=true` بوده و پایگاه‌داده خالی بوده باشد، حساب‌های نمونهٔ موجود در `README.md` با رمز `password` ساخته شده‌اند.
- بلافاصله پس از ورود با حساب مدیر مجموعه (`owner@takhtjamshid.ir`):
  - رمز حساب خود را از صفحهٔ «پروفایل» تغییر دهید.
  - رمز یا وضعیت سایر حساب‌های نمونه را از «کاربران و دپارتمان‌ها» اصلاح یا آن‌ها را غیرفعال کنید.
- برای محیط واقعی توصیه می‌شود `AUTO_SEED=false` بماند و کاربران واقعی از پنل مدیریت ساخته شوند. (توجه: تنها نقش «مدیر مجموعه» از طریق API ساختنی نیست؛ برای ساخت حساب مدیر مجموعه در پایگاه‌دادهٔ خالی، یا یک‌بار `docker compose exec app php artisan db:seed --force` را اجرا کنید و سپس حساب‌های نمونه را حذف/تغییر دهید، یا از `AUTO_SEED=true` فقط در نخستین اجرا استفاده کنید و بعد آن را `false` کنید.)

## ۴. عملیات روزمره

```bash
# مشاهدهٔ وضعیت و سلامت
docker compose ps
docker compose logs -f app
docker compose logs -f web
docker compose logs -f db

# بازراه‌اندازی
docker compose restart

# توقف (داده‌ها حفظ می‌شوند)
docker compose down

# توقف و حذف داده‌ها — هشدار: پایگاه‌داده و پیوست‌ها پاک می‌شوند
docker compose down -v

# اجرای دستورات Artisan در کانتینر برنامه
docker compose exec app php artisan about
docker compose exec app php artisan migrate:status
docker compose exec app php artisan db:seed --force
```

> پس از تغییر متغیرهای `.env`، کانتینرها را با `docker compose up -d` بازسازی/بازآفرینی کنید تا مقادیر جدید اعمال شوند.

### پشتیبان‌گیری

```bash
# ۱) پایگاه‌داده (خروجی فشرده در پوشهٔ backups)
mkdir -p backups
docker compose exec -T db sh -c 'exec mysqldump -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" --single-transaction --default-character-set=utf8mb4 "$MYSQL_DATABASE"' \
  | gzip > "backups/db-$(date +%F-%H%M).sql.gz"

# ۲) فایل‌های پیوست
docker run --rm \
  -v takhtjamshid_app_storage:/data:ro \
  -v "$PWD/backups":/backup \
  alpine tar czf "/backup/storage-$(date +%F-%H%M).tar.gz" -C /data .
```

پیشنهاد می‌شود این دو دستور در یک cron روزانه (مثلاً ساعت ۲ بامداد) اجرا و نسخه‌ها به محل دیگری منتقل شوند.

### بازیابی

```bash
# پایگاه‌داده
gunzip -c backups/db-YYYY-MM-DD-HHMM.sql.gz | \
  docker compose exec -T db sh -c 'exec mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'

# پیوست‌ها
docker run --rm \
  -v takhtjamshid_app_storage:/data \
  -v "$PWD/backups":/backup:ro \
  alpine sh -c 'cd /data && tar xzf /backup/storage-YYYY-MM-DD-HHMM.tar.gz'

docker compose restart app
```

## ۵. به‌روزرسانی نسخه

```bash
# دریافت کد جدید (یا جایگزینی پوشهٔ پروژه)
git pull        # در صورت استفاده از مخزن Git

# بیلد مجدد ایمیج‌ها و بازآفرینی کانتینرها
docker compose up -d --build

# پیگیری لاگ‌ها تا پایان مهاجرت‌ها
docker compose logs -f app
```

- مهاجرت‌های جدید به‌صورت خودکار در شروع کانتینر `app` اجرا می‌شوند.
- داده‌های پایگاه‌داده و پیوست‌ها در حجم‌ها باقی می‌مانند.
- برای پاک‌سازی کامل کش بیلد: `docker compose build --no-cache && docker compose up -d`.

## ۶. قرار گرفتن پشت HTTPS (پیشنهادی برای محیط واقعی)

پورت `web` را فقط روی `127.0.0.1` منتشر کنید و یک پروکسی معکوس با TLS (مثلاً Caddy یا Nginx میزبان) جلوی آن بگذارید:

```yaml
# در docker-compose.yml (یا فایل override)
services:
  web:
    ports:
      - "127.0.0.1:8080:80"
```

نمونهٔ Caddy:

```
tasks.example.ir {
    reverse_proxy 127.0.0.1:8080
}
```

نمونهٔ Nginx میزبان:

```nginx
server {
    listen 443 ssl http2;
    server_name tasks.example.ir;

    ssl_certificate     /etc/letsencrypt/live/tasks.example.ir/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/tasks.example.ir/privkey.pem;

    client_max_body_size 12m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 120s;
    }
}
```

در این حالت `APP_URL` را روی `https://tasks.example.ir` تنظیم و `APP_PORT` را روی `8080` (یا پورت داخلی دلخواه) نگه دارید.

## ۷. عیب‌یابی

| نشانه | بررسی / راه‌حل |
| --- | --- |
| `web` بالا نمی‌آید یا ۵۰۲ می‌دهد | `docker compose ps`؛ سلامت `app` را با `docker compose logs app` بررسی کنید. تا وقتی مهاجرت‌ها تمام نشده، `web` منتظر سالم شدن `app` می‌ماند. |
| خطای اتصال به پایگاه‌داده در لاگ `app` | رمزهای `MYSQL_*` در `.env` هماهنگ باشند. اگر حجم `mysql_data` از قبل با رمز دیگری ساخته شده، یا رمز را همان قبلی بگذارید یا حجم را با `docker compose down -v` پاک کنید (داده‌ها از دست می‌رود). |
| خطای ۴۱۳ هنگام آپلود فایل | حجم مجاز پیوست ۱۰ مگابایت است؛ سقف Nginx روی `12m` و `upload_max_filesize=12M` تنظیم شده. برای تغییر، هر دو مقدار را هماهنگ کنید. |
| خطای «Application key» یا «No application encryption key» | مطمئن شوید حجم `app_keys` مانت شده یا `APP_KEY` در `.env` تنظیم است؛ سپس `docker compose up -d` را دوباره اجرا کنید. |
| خطای دسترسی نوشتن در `storage` | کانتینر `app` را با کاربر root اجرا کنید (پیش‌فرض)؛ entrypoint مالکیت را اصلاح می‌کند. اگر volume دستی ساخته‌اید، `docker compose down && docker compose up -d` را امتحان کنید. |
| تغییرات کد در کانتینر دیده نمی‌شود | ایمیج‌ها immutable هستند؛ با `docker compose up -d --build` دوباره بیلد کنید. |
| بررسی پیکربندی Compose | `docker compose config` |
| بررسی کانفیگ Nginx | `docker compose exec web nginx -t` |
| بررسی خطای PHP | `docker compose exec app php -v` و `docker compose exec app php artisan about` |

## ۸. چک‌لیست امنیتی پیش از بهره‌برداری

- [ ] `MYSQL_PASSWORD` و `MYSQL_ROOT_PASSWORD` قوی و غیرپیش‌فرض هستند.
- [ ] `APP_DEBUG=false` است.
- [ ] `APP_URL` روی دامنهٔ واقعی با HTTPS تنظیم شده و TLS فعال است.
- [ ] `AUTO_SEED=false` شده و رمز تمام حساب‌های نمونه تغییر یافته یا حساب‌ها غیرفعال/حذف شده‌اند.
- [ ] پورت `db` به بیرون منتشر نشده است (در `docker-compose.yml` همچنان بدون `ports`).
- [ ] فایل `.env` با دسترسی محدود (مثلاً `600`) نگهداری و در مخزن کد commit نمی‌شود.
- [ ] پشتیبان‌گیری خودکار پایگاه‌داده و پیوست‌ها فعال و بازیابی آزمایش شده است.
- [ ] فایروال سرور فقط پورت‌های ۸۰/۴۴۳ (یا پورت داخلی پروکسی) را باز می‌گذارد.
- [ ] کلید `APP_KEY` (حجم `app_keys` یا مقدار `.env`) در نسخه‌های پشتیبان نگهداری می‌شود؛ بدون آن توکن‌های فعال نامعتبر می‌شوند.

## ۹. به‌روزرسانی بدون توقف (اختیاری)

برای نصب‌های بزرگ‌تر می‌توان سرویس‌های بدون حالت (`web`) را پشت پروکسی معکوس با دو نسخه جایگزین کرد؛ داده‌ها در `db` و حجم‌های `app_*` متمرکزند. حداقلِ نسخهٔ فعلی، توقف کوتاه هنگام `docker compose up -d --build` است که برای تیم‌های داخلی قابل قبول است.
