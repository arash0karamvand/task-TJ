# راهنمای استقرار تولیدی روی Windows Server + IIS

این راهنما برای اجرای کامل سامانهٔ مدیریت تسک تخت جمشید روی **Windows Server با IIS** (بدون نیاز به دامنه؛ دسترسی با IP یا نام سرور) نوشته شده است. اجرای سایت روی **ریشهٔ `/`** است و API روی `/api` قرار می‌گیرد؛ HTTPS داخلی (self-signed) به‌صورت پیش‌فرض فعال می‌شود و برنامه هنگام روشن‌شدن سرور به‌طور خودکار بالا می‌آید.

> سازگاری: Windows Server 2012 R2 (با WMF 5.1) / 2016 / 2019 / 2022 — IIS 8.5 یا 10 و PowerShell 5.1.
> «Windows Server 2014» وجود ندارد؛ اگر منظورتان 2012 R2 یا 2016 است، همین بسته روی هر دو کار می‌کند.

## ۱. معماری

```
کاربر ──HTTPS (self-signed داخلی)──▶ IIS Site: takhtjamshid
                                        ├── /assets/* , /index.html → فایل‌های استاتیک React
                                        ├── /api/* , /up ──FastCGI──▶ index.php (Laravel 12)
                                        └── سایر مسیرها → index.html (SPA history fallback)
                                                  │
                                                  ▼
                                     MySQL 8.4 (سرویس ویندوز، 127.0.0.1:3306)
```

- **ریشهٔ سایت (Physical Path):** `C:\takhtjamshid\backend\public`
  - شامل `index.php`، `web.config`، `index.html` و `assets/` (بیلد React)
  - کل کد Laravel (`app`, `vendor`, `.env`, `storage`) بیرون از Web Root است و از وب قابل دسترسی نیست.
- **PHP:** نسخه ۸.۴ NTS x64 در `C:\PHP` با FastCGI؛ افزونه‌های `pdo_mysql`, `mbstring`, `openssl`, `curl`, `fileinfo`, `dom`, `xml`, `ctype`, `tokenizer`, `bcmath`, `opcache`, `zip`, `pdo_sqlite`, `sqlite3`.
- **MySQL:** نسخه ۸.۴ x64 در `C:\mysql` به‌صورت سرویس ویندوز (نام پیش‌فرض `MySQL84`) با شروع خودکار و Recovery خودکار. اگر سرور از قبل MySQL/MariaDB داشته باشد، اسکریپت همان سرویس را شناسایی و استفاده می‌کند.
- **App Pool:** `takhtjamshid` با هویت `ApplicationPoolIdentity` و حالت `AlwaysRunning`.
- **مجوزها:** هویت App Pool، `IIS_IUSRS` و `IUSR` روی `backend\storage` و `backend\bootstrap\cache` دسترسی Modify و روی بقیهٔ `backend` فقط Read/Execute دارند.
- **گواهی HTTPS:** self-signed داخلی ساخته و به ۴۴۳ بایند می‌شود؛ فایل `.cer` برای نصب در Trusted Root کلاینت‌ها در `C:\takhtjamshid\certs\takhtjamshid-iis.cer` قرار می‌گیرد.

## ۲. محتویات بستهٔ انتشار (`release/takhtjamshid-iis.zip`)

```
backend/                     Laravel + vendor تولیدی (بدون dev) + public شامل SPA بیلدشده و web.config
scripts/windows/             اسکریپت‌های نصب، استقرار، HTTPS، بوت، پشتیبان‌گیری و بیلد
docs/IIS.md                  همین راهنما
.env.iis.example             نمونهٔ محیط تولیدی
```

فایل‌های حساس (`.env`، `storage`، `node_modules`، `tests`) داخل بسته نیستند؛ `.env` در سرور ساخته/تنظیم می‌شود و `storage` هنگام به‌روزرسانی دست‌نخورده می‌ماند.

## ۳. نصب سریع یک‌مرحله‌ای (پیشنهادی)

### آماده‌سازی بسته (روی مک/لینوکس یا سیستم دارای PHP/Composer/Node)

```bash
bash scripts/windows/build-release.sh
# خروجی: release/takhtjamshid-iis.zip
```

یا روی ویندوز با نصب PHP 8.4 / Composer / Node.js:

```powershell
.\scripts\windows\build-release.ps1 -OutputZip C:\temp\takhtjamshid-iis.zip
```

### روی Windows Server (PowerShell با Run as administrator)

1. فایل `takhtjamshid-iis.zip` را به سرور منتقل کنید (مثلاً `C:\temp\takhtjamshid-iis.zip`).
2. PowerShell را **Run as administrator** باز کنید و اجرا کنید:

```powershell
cd C:\temp
Expand-Archive .\takhtjamshid-iis.zip C:\takhtjamshid -Force
cd C:\takhtjamshid\scripts\windows
Set-ExecutionPolicy -Scope Process Bypass -Force
.\install-all.ps1 -ReleaseZip C:\temp\takhtjamshid-iis.zip -HostName <SERVER-NAME-OR-IP> `
  -OwnerEmail <OWNER-EMAIL> -OwnerPassword <STRONG-PASSWORD>
```

- حساب مدیرعامل محیط اجرا با ایمیل و رمز `-OwnerEmail` و `-OwnerPassword` ساخته می‌شود (`-OwnerName` پیش‌فرض `مدیرعامل`). برای نصب دموی تستی می‌توانید به‌جای آن‌ها `-SeedDemoData` بدهید.
- اگر `-HostName` را ندهید، نام کامپیوتر سرور (`$env:COMPUTERNAME`) استفاده می‌شود.
- مثال با IP: `.\install-all.ps1 -ReleaseZip C:\temp\takhtjamshid-iis.zip -HostName 192.168.1.50`
- این اسکریپت به‌ترتیب این کارها را انجام می‌دهد:
  1. استخراج بستهٔ انتشار در `C:\takhtjamshid`
  2. نصب نقش‌های IIS، ماژول URL Rewrite، VC++ Redistributable و PHP 8.4 NTS + پیکربندی `php.ini` + ثبت FastCGI و Handler و متغیر `HTTP_AUTHORIZATION` + حذف WebDAV
  3. نصب MySQL 8.4 (یا استفاده از سرویس MySQL موجود)، ساخت دیتابیس `takhtjamshid` و کاربر اختصاصی با رمز تصادفی قوی، تنظیم سرویس Auto-start و Recovery
  4. ساخت App Pool و Site روی `C:\takhtjamshid\backend\public`، ساخت `.env`، تنظیم `APP_KEY`، مجوزهای `icacls`، اجرای مهاجرت‌ها، درج داده‌های اولیه در دیتابیس خالی، `php artisan optimize`
  5. ساخت گواهی self-signed برای `<HostName>`، بایند HTTPS روی ۴۴۳، باز کردن پورت‌های فایروال ۸۰/۴۴۳، تنظیم `APP_URL=https://<HostName>`
  6. ثبت Task Scheduler با نام `TakhtJamshid-Startup` برای اجرا در هر بوت با کاربر `SYSTEM`
  7. نوشتن خلاصه و رمزها در `C:\takhtjamshid\logs\install-credentials.txt` (دسترسی فقط Administrator و SYSTEM)

### نصب آفلاین (بدون اینترنت روی سرور)

اگر سرور به اینترنت دسترسی ندارد، فایل‌های زیر را از قبل دانلود و به سرور منتقل کنید و مسیرشان را با پارامتر بدهید:

- PHP 8.4 NTS x64 ZIP (از `windows.php.net/downloads/releases/`)
- URL Rewrite 2.1 x64 MSI (از مایکروسافت)
- MySQL 8.4 ZIP (`mysql-8.4.x-winx64.zip` از `dev.mysql.com`)
- VC++ Redistributable x64 (در صورت نبود `vcruntime140.dll` روی سیستم)

```powershell
.\install-all.ps1 -ReleaseZip C:\temp\takhtjamshid-iis.zip -HostName 192.168.1.50 `
  -OwnerEmail <OWNER-EMAIL> -OwnerPassword <STRONG-PASSWORD> `
  -PhpZipPath C:\temp\php-8.4.x-nts-Win32-vs17-x64.zip `
  -RewriteMsiPath C:\temp\rewrite_amd64_en-US.msi `
  -MySqlZipPath C:\temp\mysql-8.4.3-winx64.zip `
  -PhpVersion 8.4 -MySqlVersion 8.4.3
```

> در این حالت اگر VC++ runtime نصب نباشد، ابتدا `vc_redist.x64.exe` را دستی نصب کنید (یا در صورت نبود اینترنت، نصب PHP خطا می‌دهد و باید VC++ x64 را از قبل نصب کنید).

### حالت اجرا (Production) و حساب مدیرعامل

- در نصب تولیدی **هیچ داده یا حساب نمونه‌ای ساخته نمی‌شود** و اسکریپت هرگز `db:seed` دمو را خودکار اجرا نمی‌کند.
- اسکریپت `deploy-iis.ps1` پس از مهاجرت‌ها، در صورت نبود مدیرعامل دستور `php artisan app:init-production` را اجرا می‌کند که فقط این‌ها را می‌سازد:
  - نقش‌های سیستمی (مدیرعامل، مدیر، کارمند، حسابدار) و ۶ دپارتمان
  - تک حساب مدیرعامل با نام/ایمیل/رمز داده‌شده
- ایمیل و رمز مدیرعامل را هنگام نصب با `-OwnerEmail` و `-OwnerPassword` مشخص می‌کنید (نام پیش‌فرض `مدیرعامل` است و با `-OwnerName` قابل تغییر). این اطلاعات در `C:\takhtjamshid\logs\install-credentials.txt` ذخیره می‌شود. **رمز را پس از اولین ورود تغییر دهید.**
- در به‌روزرسانی‌ها اگر مدیرعامل از قبل وجود داشته باشد، این مرحله رد می‌شود و رمز/داده‌ها بازنویسی نمی‌شوند.
- **دموی تستی:** سیدرهای نمونه در `backend/database/seeders` باقی مانده‌اند ولی خودکار اجرا نمی‌شوند. برای ساخت داده‌های نمونه (فقط در محیط تست) یکی از دو کار را انجام دهید:
  - هنگام نصب: `-SeedDemoData` را به `install-all.ps1` بدهید (حساب‌های نمونه با رمز `password`)، یا
  - پس از نصب: `cd C:\takhtjamshid\backend; C:\PHP\php.exe artisan db:seed --force`
- نسخهٔ کامل دمو (سورس، dump دیتابیس، سیدرها و بستهٔ IIS دمو) در پوشهٔ `archive/demo-version/` پروژه نگهداری می‌شود.

### گزینه‌های مفید `install-all.ps1`

| پارامتر | پیش‌فرض | توضیح |
| --- | --- | --- |
| `-InstallDir` | `C:\takhtjamshid` | مسیر نصب برنامه |
| `-HostName` | نام کامپیوتر | نام میزبان یا IP برای گواهی و `APP_URL` |
| `-SiteName` / `-AppPoolName` | `takhtjamshid` | نام سایت و App Pool در IIS |
| `-DbName` / `-DbUser` / `-DbPassword` | `takhtjamshid` / رمز تصادفی | مشخصات دیتابیس |
| `-MySqlService` | `MySQL84` | نام سرویس MySQL (اگر موجود باشد شناسایی می‌شود) |
| `-MySqlRootPassword` | رمز تصادفی | رمز root برای نصب جدید یا اتصال به MySQL موجود |
| `-OwnerName` | `مدیرعامل` | نام مدیرعامل تولیدی |
| `-OwnerEmail` | (الزامی در حالت تولیدی) | ایمیل مدیرعامل تولیدی |
| `-OwnerPassword` | (الزامی در حالت تولیدی) | رمز قوی مدیرعامل تولیدی |
| `-SkipHttps` | خاموش | اگر HTTPS نمی‌خواهید، فقط HTTP روی ۸۰ |
| `-SeedDemoData` | خاموش | فقط برای تست: درج داده‌های نمونه (حساب‌های نمونه با رمز `password`). در حالت عادی استفاده نکنید |

## ۴. اولین ورود و کارهای پس از نصب

1. اگر گواهی self-signed است، فایل `C:\takhtjamshid\certs\takhtjamshid-iis.cer` را روی کلاینت‌ها نصب کنید:
   دوبار کلیک → **Install Certificate** → **Local Machine** → **Place all certificates in the following store** → **Trusted Root Certification Authorities** → Finish.
   (برای کلاینت‌های دامنه‌ای می‌توانید این کار را با Group Policy هم انجام دهید.)
2. آدرس `https://<HostName>/` را باز کنید.
3. با حساب مدیرعامل تولیدی وارد شوید:
   - ایمیل: همان `-OwnerEmail` که هنگام نصب داده‌اید
   - رمز: همان `-OwnerPassword` (در `C:\takhtjamshid\logs\install-credentials.txt` هم ذخیره شده است)
4. **در نصب تولیدی هیچ حساب نمونه‌ای وجود ندارد** و صفحهٔ ورود هم بخش حساب‌های نمایشی ندارد. بلافاصله رمز مدیرعامل را از «پروفایل» تغییر دهید و سپس مدیران، کارشناسان و سایر کاربران واقعی را از «مدیریت کاربران» بسازید (نقش‌ها، دسترسی بخش‌ها و مدیر مستقیم هر نفر را همان‌جا تعیین کنید).
5. رمزهای دیتابیس و مدیرعامل در `C:\takhtjamshid\logs\install-credentials.txt` ذخیره شده است (این فایل فقط برای Administrator قابل خواندن است؛ پس از یادداشت‌برداری در محل امن نگهداری کنید).
6. **فقط برای تست دمو:** اگر `-SeedDemoData` را هنگام نصب داده باشید یا دستی در `C:\takhtjamshid\backend` دستور `C:\PHP\php.exe artisan db:seed --force` را اجرا کنید، حساب‌های نمونهٔ دمو (رمز `password`) و تسک‌های نمونه ساخته می‌شوند؛ این داده‌ها نباید در محیط واقعی بمانند. نسخهٔ کامل دمو در `archive/demo-version/` نگهداری می‌شود.

## ۵. اجرای خودکار هنگام روشن‌شدن سرور

برنامه برای بالا آمدن بعد از هر بوت چند لایه دارد:

1. **سرویس MySQL:** `StartupType = Automatic` و Recovery خودکار (`restart` بعد از خطا).
2. **سرویس IIS (W3SVC):** شروع خودکار.
3. **App Pool و Site:** `autoStart=true`، `startMode=AlwaysRunning` و `serverAutoStart=true`.
4. **Scheduled Task «TakhtJamshid-Startup»:** در هر بوت با کاربر `SYSTEM` و بالاترین سطح اجرا می‌شود:
   - فایل `C:\takhtjamshid\scripts\windows\run-startup.cmd` → `startup-check.ps1`
   - سرویس MySQL (شناسایی خودکار یا از `logs\mysql-service.txt`) را در صورت خاموش بودن روشن می‌کند و تا آماده‌شدن پورت ۳۳۰۶ صبر می‌کند.
   - سرویس `W3SVC`، App Pool و Site را در صورت خاموش بودن استارت می‌زند.
   - یک درخواست گرم‌کننده به `APP_URL` می‌فرستد و نتیجه را در `C:\takhtjamshid\logs\startup.log` ثبت می‌کند.

بررسی صحت:
```powershell
Get-Service MySQL84, W3SVC | Format-Table Name, Status, StartType
Get-ScheduledTask -TaskName 'TakhtJamshid-Startup' | Get-ScheduledTaskInfo
Get-Content C:\takhtjamshid\logs\startup.log -Tail 30
Get-Website -Name takhtjamshid | Format-List Name, State, PhysicalPath
Get-WebAppPoolState -Name takhtjamshid
```

## ۶. عملیات روزمره

```powershell
# ری‌استارت سایت/اپ‌پول
Restart-WebAppPool -Name takhtjamshid
Restart-Service W3SVC -Force

# بررسی سلامت Laravel
cd C:\takhtjamshid\backend
C:\PHP\php.exe artisan about
C:\PHP\php.exe artisan migrate:status

# اجرای دستورات Artisan در محیط تولید
C:\PHP\php.exe artisan optimize:clear
C:\PHP\php.exe artisan optimize

# لاگ‌ها
Get-Content C:\takhtjamshid\backend\storage\logs\laravel-*.log -Tail 50
Get-Content C:\PHP\logs\php_errors.log -Tail 50
Get-Content C:\inetpub\logs\LogFiles\W3SVC*\*.log -Tail 50
```

### به‌روزرسانی نسخه

1. بستهٔ جدید را با `build-release.sh` / `build-release.ps1` بسازید.
2. ZIP را روی سرور در مسیر موقت باز کنید و فایل‌ها را روی `C:\takhtjamshid\backend` جایگزین کنید (`.env` و `storage` در بسته نیستند و دست‌نخورده می‌مانند؛ بهتر است ابتدا یک بکاپ بگیرید):
   ```powershell
   .\scripts\windows\backup-iis.ps1 -RegisterSchedule -Time '02:00'   # بار اول
   ```
3. اسکریپت استقرار را با همان تنظیمات HTTPS اجرا کنید تا مهاجرت‌ها، کش‌ها و مجوزها اعمال شوند:
   ```powershell
   cd C:\takhtjamshid\scripts\windows
   .\deploy-iis.ps1 -InstallDir C:\takhtjamshid -HostName <SERVER-NAME-OR-IP> -EnableHttps
   ```
   > اگر `-EnableHttps` را در به‌روزرسانی ندهید، `APP_URL` به `http` برمی‌گردد؛ در محیط HTTPS آن را حتماً بدهید. در به‌روزرسانی‌ها چون مدیرعامل از قبل وجود دارد، هیچ داده یا رمزی بازنویسی نمی‌شود.
4. برای توقف کوتاه هنگام کپی فایل‌ها می‌توانید یک فایل `app_offline.htm` در `C:\takhtjamshid\backend\public` بگذارید و بعد حذف کنید.

### پشتیبان‌گیری و بازیابی

```powershell
cd C:\takhtjamshid\scripts\windows
.\backup-iis.ps1 -InstallDir C:\takhtjamshid -BackupDir C:\Backups\takhtjamshid -KeepDays 14 -RegisterSchedule -Time '02:00'
```

- خروجی‌ها: `db-YYYYMMDD-HHMMSS.zip` (شامل dump فشرده‌شدهٔ SQL) و `storage-YYYYMMDD-HHMMSS.zip` (پیوست‌ها).
- بازیابی دیتابیس:
  ```powershell
  Expand-Archive C:\Backups\takhtjamshid\db-YYYYMMDD-HHMMSS.zip C:\temp\restore -Force
  C:\mysql\bin\mysql.exe --protocol=tcp -h 127.0.0.1 -P 3306 -u takhtjamshid -p takhtjamshid < C:\temp\restore\db-YYYYMMDD-HHMMSS.sql
  ```
- بازیابی پیوست‌ها: محتویات `storage-*.zip` را در `C:\takhtjamshid\backend\storage\app\` استخراج کنید.

## ۷. پیکربندی‌های مهم انجام‌شده

### `backend/public/web.config`

- `/api/...` و `/up` → Rewrite به `index.php` (FastCGI)
- بقیهٔ مسیرها → `index.html` (SPA)؛ فایل‌های موجود استاتیک مستقیم سرو می‌شوند.
- **هدر Authorization:** قاعدهٔ `Forward Authorization Header` مقدار `HTTP_AUTHORIZATION` را به FastCGI می‌رساند؛ متغیر آن در سطح سرور (ApplicationHost) با `allowedServerVariables` مجاز شده است (توسط اسکریپت).
- حداکثر حجم درخواست: `maxAllowedContentLength=16777216` (۱۶ مگابایت) هماهنگ با سقف ۱۲M/۱۶M در PHP و پیوست ۱۰ مگابایتی.
- هدرهای امنیتی: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` و حذف `X-Powered-By`.
- `index.html` بدون کش؛ `assets/` با کش یک‌ساله و `immutable`.
- MIMEهای `.woff2`, `.woff`, `.webmanifest`.

### PHP (`C:\PHP\php.ini`)

- `upload_max_filesize=12M`, `post_max_size=16M`, `memory_limit=256M`, `max_execution_time=60`, `max_input_vars=3000`
- `date.timezone=Asia/Tehran`، `expose_php=Off`، `display_errors=Off`، `log_errors=On`
- `cgi.fix_pathinfo=0`، `cgi.force_redirect=0`، `fastcgi.impersonate=1`
- OPcache فعال با `memory_consumption=128`, `max_accelerated_files=20000`

### `.env` تولیدی (`C:\takhtjamshid\backend\.env`)

`APP_ENV=production`, `APP_DEBUG=false`, `LOG_CHANNEL=daily`, `SESSION_DRIVER=database`, `CACHE_STORE=database`, `QUEUE_CONNECTION=database`, `DB_CONNECTION=mysql`, `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `APP_URL=https://<HostName>`

> هر بار که `.env` را دستی تغییر دادید، این دستور را اجرا کنید: `C:\PHP\php.exe artisan optimize:clear; C:\PHP\php.exe artisan optimize`

## ۸. عیب‌یابی

| نشانه | علت احتمالی و راه‌حل |
| --- | --- |
| **HTTP 500.19** (خطای پیکربندی) | URL Rewrite نصب نیست، یا `web.config` مشکل XML دارد، یا بخشی از پیکربندی در سطح سرور قفل است. `install-iis-php.ps1` را اجرا کنید و `C:\Windows\System32\inetsrv\rewrite.dll` را بررسی کنید. |
| **HTTP 500.3 / 500.0** (FastCGI) | مسیر `C:\PHP\php-cgi.exe` یا Handler درست نیست؛ `Register-PhpFastCgi` در `install-iis-php.ps1` دوباره اجرا شود. `C:\PHP\logs\php_errors.log` را ببینید. |
| **HTTP 500 با پیام «Unable to create directory»** | مجوز نوشتن `storage` یا `bootstrap\cache` برای هویت App Pool/`IIS_IUSRS`/`IUSR` تنظیم نشده؛ `deploy-iis.ps1` را دوباره اجرا کنید. |
| **APIها 401 می‌دهند ولی ورود درست است** | هدر `Authorization` به PHP نمی‌رسد: وجود `HTTP_AUTHORIZATION` در `allowedServerVariables` و قاعدهٔ `Forward Authorization Header` در `web.config` را بررسی کنید و `iisreset` بزنید. |
| **PATCH/DELETE خطای 405 می‌دهند** | WebDAV فعال است یا Request Filtering متد را بسته؛ اسکریپت `install-iis-php.ps1`/`Register-PhpFastCgi` را اجرا کنید و در `web.config` بودن `verbs allowUnlisted=true` را بررسی کنید. |
| **خطای 404 برای `/api/...`** | Handler `PHP_FastCGI` یا قاعدهٔ Rewrite API وجود ندارد؛ `Register-PhpFastCgi` را اجرا و IIS را ری‌استارت کنید. |
| **رفرش صفحه در `/tasks` خطای 404 می‌دهد** | قاعدهٔ `React SPA history fallback` یا URL Rewrite فعال نیست. |
| **آپلود خطای 413 می‌دهد** | `maxAllowedContentLength` در `web.config` و `upload_max_filesize`/`post_max_size` در `php.ini` را بررسی کنید (بعد از تغییر، IIS را ری‌استارت کنید). |
| **خطای اتصال به MySQL** (`Connection refused` / `Access denied`) | سرویس MySQL در حال اجرا باشد (`Get-Service MySQL84`)، پورت ۳۳۰۶ و رمزهای `.env` با `install-credentials.txt` هماهنگ باشند. `C:\takhtjamshid\logs\startup.log` را ببینید. |
| **خطای «could not find driver»** | افزونهٔ `pdo_mysql` در `php.ini` فعال نیست یا `extension_dir` درست نیست. |
| **هشدار امنیتی مرورگر برای HTTPS** | گواهی self-signed در Trusted Root کلاینت نصب نشده؛ فایل `certs\takhtjamshid-iis.cer` را روی کلاینت نصب کنید. |
| **سایت بعد از ری‌استارت بالا نمی‌آید** | `Get-ScheduledTask -TaskName 'TakhtJamshid-Startup'` و `C:\takhtjamshid\logs\startup.log` را بررسی کنید؛ اجرای دستی: `powershell -ExecutionPolicy Bypass -File C:\takhtjamshid\scripts\windows\startup-check.ps1`. |
| **تغییر کد/نسخه دیده نمی‌شود** | کش Laravel: `php artisan optimize:clear; php artisan optimize` و `Restart-WebAppPool -Name takhtjamshid`. |
| **ورود با حساب‌های نمونه کار نمی‌کند** | در حالت اجرا حساب نمونه ساخته نمی‌شود؛ با حساب مدیرعامل (ایمیل و رمز `-OwnerEmail`/`-OwnerPassword` داده‌شده در نصب) وارد شوید یا برای تست، سیدر دمو را دستی اجرا کنید. |
| **پورت ۸۰ در استفاده است** | Default Web Site متوقف شده است؛ اگر سایت دیگری روی ۸۰ است، `-Port` دیگری به اسکریپت بدهید یا آن سایت را متوقف کنید. |

## ۹. چک‌لیست امنیتی

- [ ] حساب‌های نمونه/دمو در دیتابیس تولیدی وجود ندارند (فقط کاربران واقعی).
- [ ] رمز مدیرعامل پس از اولین ورود تغییر یافته است.
- [ ] `APP_DEBUG=false` و `APP_ENV=production` است.
- [ ] رمزهای دیتابیس قوی و غیرپیش‌فرض‌اند (در `install-credentials.txt` تولید خودکار شده‌اند).
- [ ] فایل `install-credentials.txt` فقط برای Administrator قابل خواندن است و در محل امن نگهداری می‌شود.
- [ ] فایروال فقط پورت‌های لازم (۴۴۳ و در صورت نیاز ۸۰) را باز کرده است.
- [ ] روی کلاینت‌ها گواهی `.cer` در Trusted Root نصب شده تا HTTPS معتبر باشد.
- [ ] پشتیبان‌گیری زمان‌بندی‌شده فعال و یک بار بازیابی آزمایش شده است.
- [ ] دسترسی وب به `.env`، `storage` و `vendor` وجود ندارد (چون Web Root فقط `backend\public` است).
- [ ] سرویس‌ها و Scheduled Task پس از یک ری‌استارت واقعی سرور آزمایش شده‌اند.

## ۱۰. ساختار اسکریپت‌ها

| فایل | وظیفه |
| --- | --- |
| `install-all.ps1` | نصب کامل یک‌مرحله‌ای (IIS + PHP + MySQL + Deploy + HTTPS + Startup) |
| `install-iis-php.ps1` | فعال‌سازی IIS، نصب URL Rewrite/VC++/PHP 8.4 و ثبت FastCGI |
| `install-mysql.ps1` | نصب/استفاده از MySQL، ساخت دیتابیس و کاربر، Auto-start و Recovery |
| `deploy-iis.ps1` | ساخت App Pool/Site، `.env`، ACLها، migrate، راه‌اندازی تولیدی مدیرعامل (`app:init-production`) و optimize، شروع سایت |
| `setup-https.ps1` | ساخت گواهی self-signed، بایند ۴۴۳، خروجی `.cer` و تنظیم `APP_URL` |
| `register-startup.ps1` | ثبت Task Scheduler در Startup و تنظیم Auto-start سرویس‌ها |
| `startup-check.ps1` | اسکریپت اجراشونده در بوت (MySQL، IIS، App Pool، Site، Warm-up) |
| `backup-iis.ps1` | پشتیبان‌گیری DB و پیوست‌ها + امکان زمان‌بندی روزانه |
| `build-release.sh` / `build-release.ps1` | ساخت بستهٔ انتشار از سورس پروژه |
| `common.ps1` | توابع کمکی مشترک |
