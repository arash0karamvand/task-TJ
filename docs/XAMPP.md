# راهنمای استقرار روی XAMPP (Apache + MySQL/MariaDB + PHP)

این روش برای اجرای سامانه روی سیستم‌های ویندوز/macOS با XAMPP است و در محیط فعلی پروژه پیاده‌سازی و تست شده است.

- **آدرس سامانه:** `http://localhost/takhtjamshid/`
- **پایگاه‌داده:** MariaDB/MySQL داخل XAMPP با نام `takhtjamshid`
- **PHP:** همان PHP داخلی XAMPP (8.2 یا بالاتر؛ تست‌شده با PHP 8.5)

## ۱. پیش‌نیازها و راه‌اندازی XAMPP

1. XAMPP را نصب کنید (در macOS: `/Applications/XAMPP`).
2. از **XAMPP Manager** یا **XAMPP Control Panel** دو سرویس زیر را روشن کنید:
   - **Apache** (پورت ۸۰)
   - **MySQL** (پورت ۳۳۰۶)
3. ماژول `mod_rewrite` در Apache فعال باشد (در XAMPP به‌صورت پیش‌فرض فعال است) و `AllowOverride All` برای `htdocs` مجاز باشد (پیش‌فرض XAMPP).

## ۲. ساختار فایل‌ها پس از استقرار

اسکریپت `scripts/deploy-xampp.sh` دو پوشهٔ خواهر در `htdocs` می‌سازد:

```
/Applications/XAMPP/xamppfiles/htdocs/
├── takhtjamshid/            ← ریشهٔ سند عمومی (Document Root)
│   ├── index.php            ← نقطهٔ ورود Laravel (به پوشهٔ اپ اشاره می‌کند)
│   ├── .htaccess            ← مسیرهای /api به لاراول، بقیه به SPA
│   ├── index.html           ← بیلد React
│   └── assets/              ← فایل‌های استاتیک Vite
└── takhtjamshid-app/        ← اپلیکیشن Laravel (از وب مسدود است)
    ├── .htaccess            ← Require all denied
    ├── .env, app/, config/, database/, storage/, vendor/, ...
```

- آدرس پایهٔ فرانت‌اند در بیلد روی `/takhtjamshid/` تنظیم می‌شود (`VITE_BASE_PATH`) و آدرس API برابر `/takhtjamshid/api` است (`VITE_API_BASE`). بنابراین SPA و API هم‌مبدأ هستند و نیازی به CORS نیست.
- پوشهٔ `takhtjamshid-app` با `.htaccess` (`Require all denied`) از دسترسی وب مسدود می‌شود؛ مثلاً `http://localhost/takhtjamshid-app/.env` پاسخ ۴۰۳ می‌دهد.
- پیوست‌های تسک‌ها در `takhtjamshid-app/storage/app/private` ذخیره می‌شوند و با بازاستقرار پاک نمی‌شوند.

## ۳. تنظیمات پایگاه‌داده (`backend/.env`)

فایل `backend/.env` (که هنگام استقرار به پوشهٔ اپ کپی می‌شود) به‌صورت پیش‌فرض برای XAMPP تنظیم شده است:

```env
APP_URL=http://localhost/takhtjamshid
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=takhtjamshid
DB_USERNAME=root
DB_PASSWORD=
```

اگر برای کاربر `root` در XAMPP رمز گذاشته‌اید، `DB_PASSWORD` را در `backend/.env` وارد کنید. اسکریپت استقرار دیتابیس `takhtjamshid` را با کاراکترست `utf8mb4` به‌صورت خودکار می‌سازد.

## ۴. استقرار (بار اول)

از ریشهٔ پروژه (ترمینال macOS؛ در ویندوز از Git Bash یا WSL استفاده کنید):

```bash
chmod +x scripts/deploy-xampp.sh
RUN_SEED=1 ./scripts/deploy-xampp.sh
```

این اسکریپت به‌ترتیب:

1. فرانت‌اند را با مسیر پایهٔ `/takhtjamshid/` بیلد می‌کند (`npm run build`).
2. مطمئن می‌شود دیتابیس `takhtjamshid` در MariaDB/MySQL وجود دارد.
3. اپلیکیشن Laravel را به `htdocs/takhtjamshid-app` همگام می‌کند (`.env`، `vendor` و کدها).
4. بیلد SPA و `index.php` و `.htaccess` را در `htdocs/takhtjamshid` قرار می‌دهد.
5. مجوزهای خواندن/نوشتن را تنظیم می‌کند (Apache کاربر `daemon` است).
6. مهاجرت‌ها را با PHP خود XAMPP اجرا می‌کند و چون `RUN_SEED=1` داده‌اید، داده‌های نمونه را درج می‌کند.

سپس در مرورگر باز کنید: **`http://localhost/takhtjamshid/`**

> در اجراهای بعدی فقط `./scripts/deploy-xampp.sh` را اجرا کنید (بدون `RUN_SEED`) تا رمزهای تغییریافته و داده‌ها دست‌نخورده بمانند. `RUN_SEED=1` فقط برای بار اول یا بازنشانی حساب‌های نمونه استفاده شود.

## ۵. به‌روزرسانی پس از تغییر کد

```bash
./scripts/deploy-xampp.sh
```

- کد بک‌اند و بیلد فرانت‌اند همگام می‌شوند.
- مهاجرت‌های جدید اجرا می‌شوند.
- حجم‌ها/داده‌ها (پایگاه‌داده و `storage`) حفظ می‌شوند.
- اگر فایل‌های کش‌شدهٔ Laravel (مثل `bootstrap/cache/config.php`) مشکل‌ساز شدند، اسکریپت خودش `artisan optimize:clear` را اجرا می‌کند.

## ۶. پشتیبان‌گیری و بازیابی

```bash
XAMPP=/Applications/XAMPP/xamppfiles
APP="$XAMPP/htdocs/takhtjamshid-app"
BACKUP="$HOME/takhtjamshid-backups"
mkdir -p "$BACKUP"

# پایگاه‌داده
"$XAMPP/bin/mysqldump" -u root --default-character-set=utf8mb4 --single-transaction takhtjamshid \
  | gzip > "$BACKUP/db-$(date +%F-%H%M).sql.gz"

# پیوست‌ها
tar czf "$BACKUP/storage-$(date +%F-%H%M).tar.gz" -C "$APP/storage/app" .
```

بازیابی:

```bash
gunzip -c "$BACKUP/db-YYYY-MM-DD-HHMM.sql.gz" | "$XAMPP/bin/mysql" -u root takhtjamshid
tar xzf "$BACKUP/storage-YYYY-MM-DD-HHMM.tar.gz" -C "$APP/storage/app"
```

## ۷. عیب‌یابی

| نشانه | راه‌حل |
| --- | --- |
| `http://localhost/takhtjamshid/` نمایش «Index of ...» یا ۴۰۴ | مطمئن شوید فایل‌های `index.html`، `index.php` و `.htaccess` در `htdocs/takhtjamshid` وجود دارند؛ `./scripts/deploy-xampp.sh` را دوباره اجرا کنید. |
| ۴۰۴ روی مسیرهایی مثل `/takhtjamshid/tasks` یا `/takhtjamshid/api/...` | `mod_rewrite` در Apache فعال و `AllowOverride All` برای `htdocs` مجاز باشد. |
| خطای اتصال به پایگاه‌داده (`Access denied` یا `Connection refused`) | MySQL در XAMPP روشن باشد و `DB_USERNAME`/`DB_PASSWORD` در `backend/.env` با XAMPP هماهنگ باشد. سپس استقرار را دوباره اجرا کنید. |
| خطای دسترسی یا نوشتن در `storage` / `bootstrap/cache` | `./scripts/deploy-xampp.sh` مجوزها را اصلاح می‌کند؛ در صورت نیاز: `chmod -R a+rwX "$XAMPP/htdocs/takhtjamshid-app/storage" "$XAMPP/htdocs/takhtjamshid-app/bootstrap/cache"`. |
| تغییرات کد دیده نمی‌شود | بیلد مجدد با `./scripts/deploy-xampp.sh` و سپس رفرش سخت مرورگر (`Cmd+Shift+R` / `Ctrl+F5`). |
| Apache روی پورت ۸۰ بالا نمی‌آید | پورت ۸۰ توسط سرویس دیگری اشغال است (یا پورت ۸۰ را در XAMPP آزاد کنید یا پورت Apache را در XAMPP تغییر دهید؛ آدرس سامانه همان `http://localhost/takhtjamshid/` می‌ماند). |
| خطای ۴۰۳ روی `/takhtjamshid-app/...` | این رفتار درست است؛ اپلیکیشن عمداً از دسترسی وب مسدود شده است. |
| بررسی سلامت API | `curl -s -o /dev/null -w "%{http_code}" http://localhost/takhtjamshid/api/auth/me` باید ۴۰۱ برگرداند (یعنی API و بازنویسی مسیرها فعال است). |

## ۸. نکات امنیتی

- این روش برای اجرای داخلی روی XAMPP مناسب است. برای محیط اینترنت/شرکتی، استفاده از داکر پشت Nginx با HTTPS (سند [`DEPLOYMENT.md`](DEPLOYMENT.md)) توصیه می‌شود.
- رمز حساب‌های نمونه (`password`) را بلافاصله تغییر دهید یا حساب‌ها را غیرفعال کنید.
- در `backend/.env` برای محیط واقعی `APP_DEBUG=false` بگذارید.
- فایل `backend/.env` را در مخزن کد قرار ندهید.

## ۹. راه‌اندازی موقت بدون دسترسی ادمین (Fallback)

اگر سرویس‌های XAMPP (Apache/MySQL) در دسترس نباشند یا امکان Start از XAMPP Manager نباشد، اسکریپت زیر بدون نیاز به root پروژه را بالا می‌آورد:

```bash
./scripts/local/run-local.sh
# آدرس: http://localhost:8080/takhtjamshid/
./scripts/local/stop-local.sh
```

- MariaDB خود XAMPP را با datadir کاربری در `.runtime/mysql-data` روی پورت `3307` اجرا می‌کند و مهاجرت‌ها را اجرا می‌کند. در حالت عادی هیچ داده نمونه‌ای ساخته نمی‌شود؛ برای ساخت مدیرعامل، قبل از اجرا متغیرهای `INITIAL_OWNER_EMAIL` و `INITIAL_OWNER_PASSWORD` را تنظیم کنید (یا برای تست دمو، `db:seed` را دستی اجرا کنید).
- PHP built-in server را روی پورت `8080` با روتر `scripts/local/router.php` اجرا می‌کند (SPA در `/takhtjamshid/` و API در `/takhtjamshid/api`).
- این حالت موقت است و به دیتابیس اصلی XAMPP (پورت ۳۳۰۶) دست نمی‌زند.
