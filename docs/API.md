# قرارداد API — سامانهٔ مدیریت تسک تخت جمشید

- **آدرس پایه:** `/api` (در استقرار داکر، همان دامنهٔ SPA؛ در توسعه، پروکسی Vite به `http://127.0.0.1:8000`)
- **احراز هویت:** توکن Sanctum با هدر `Authorization: Bearer <token>`
- **هدر پیشنهادی:** `Accept: application/json` (برای دریافت خطاهای JSON)
- **قاعدهٔ پاسخ‌ها:** داده‌ها معمولاً داخل کلید `data` برمی‌گردند. لیست تسک‌ها شکل صفحه‌بندی‌شدهٔ Laravel Resource دارد (`data`, `links`, `meta`).

## خطاها

| کد | معنا |
| --- | --- |
| `401` | توکن نامعتبر یا ارسال‌نشده |
| `403` | نقش کاربر اجازهٔ این عملیات را ندارد |
| `404` | منبع یافت نشد (یا برای کاربر قابل مشاهده نیست) |
| `422` | خطای اعتبارسنجی؛ شامل `message` و `errors` |
| `429` | محدودیت نرخ (ورود: حداکثر ۵ تلاش در دقیقه) |

## احراز هویت و پروفایل

| متد | مسیر | دسترسی | توضیح |
| --- | --- | --- | --- |
| `POST` | `/auth/login` | عمومی | ورود با `email`, `password`, اختیاری `device_name`. خروجی: `{ data: { token, user } }` |
| `POST` | `/auth/logout` | همه | باطل‌کردن توکن جاری |
| `GET` | `/auth/me` | همه | اطلاعات کاربر جاری: `{ data: user }` |
| `PATCH` | `/profile` | همه | ویرایش `name`, `phone`, `job_title` و در صورت تغییر رمز: `current_password`, `password`, `password_confirmation` |

نمونهٔ ورود:

```bash
curl -s -X POST http://localhost:8080/api/auth/login \
  -H 'Accept: application/json' -H 'Content-Type: application/json' \
  -d '{"email":"owner@takhtjamshid.ir","password":"password"}'
```

## داشبورد

| متد | مسیر | توضیح |
| --- | --- | --- |
| `GET` | `/dashboard` | خروجی: `{ data: { stats, priorities, tomorrow_date, tomorrow, mine, team } }` |

- `stats`: `open`, `in_progress`, `done_week`, `overdue`, `today`, `tomorrow`
- `priorities`: شمارش تسک‌های باز به تفکیک `urgent`, `high`, `medium`, `low`
- `tomorrow_date`: تاریخ فردا (میلادی ISO) — `tomorrow`: تسک‌های باز فردا
- `mine`: تا ۶ تسک باز ارجاع‌شده به کاربر جاری
- `team`: فقط برای `owner` و `supervisor` (`users_count`, `open_tasks`)، در غیر این صورت `null`

## تسک‌ها

| متد | مسیر | دسترسی | توضیح |
| --- | --- | --- | --- |
| `GET` | `/tasks` | همه | فهرست صفحه‌بندی‌شده با فیلترها |
| `POST` | `/tasks` | همه (قواعد ارجاع) | ساخت تسک |
| `GET` | `/tasks/{task}` | در صورت دسترسی مشاهده | جزئیات تسک |
| `PUT` / `PATCH` | `/tasks/{task}` | سازنده/مدیران طبق Policy | ویرایش تسک |
| `DELETE` | `/tasks/{task}` | سازنده/مدیران طبق Policy | حذف تسک |
| `PATCH` | `/tasks/{task}/status` | مسئول/سازنده/مدیران طبق Policy | تغییر وضعیت (`status`) |
| `GET` | `/tasks/calendar` | همه | تسک‌های دارای سررسید در بازه یا ماه |
| `GET` | `/tasks/grouped` | همه (`by=assignee` فقط مدیران) | گروه‌بندی بر اساس اولویت یا افراد |

### فیلترهای `GET /tasks`

`status` (`todo`, `in_progress`, `done`, `canceled`, `open`)، `priority` (`urgent`, `high`, `medium`, `low`)، `assignee_id`، `department_id`، `from` و `to` (`YYYY-MM-DD`)، `q` (جست‌وجو در عنوان و توضیحات)، `visibility` (`department`, `private`)، `scope` (`mine`, `department`, `all`)، `sort` (`priority`, `due_date`, `created_at`)، `per_page` (۱ تا ۲۰۰، پیش‌فرض ۲۰).

### فیلدهای تسک

| فیلد | توضیح |
| --- | --- |
| `title` | عنوان (اجباری، حداکثر ۱۸۰ کاراکتر) |
| `description` | توضیحات (اختیاری، حداکثر ۵۰۰۰) |
| `priority` | `urgent` / `high` / `medium` / `low` |
| `assignee_id` | شناسهٔ کاربر فعال مسئول انجام |
| `due_date` | تاریخ سررسید میلادی `YYYY-MM-DD` (اختیاری) |
| `due_time` | ساعت `HH:MM` (اختیاری) |
| `visibility` | `department` (پیش‌فرض) یا `private`؛ فقط مدیران می‌توانند `private` انتخاب کنند |

خروجی تسک شامل `assignee`, `creator`, `department`, `due_date`, `due_time`, `is_overdue`, `comments_count`, `comments`, `attachments`, `can: { update, update_status, delete, set_visibility }` و برچسب‌های فارسی است.

### قواعد ارجاع و مشاهده

- `owner`: همهٔ کاربران فعال را می‌تواند مسئول کند و همهٔ تسک‌ها را می‌بیند/مدیریت می‌کند.
- `supervisor`: به همهٔ کاربران فعال به‌جز `owner` تسک می‌دهد؛ تسک‌های سازمان را می‌بیند و `by=assignee` مجاز است.
- `employee`: فقط برای خودش تسک می‌سازد (مسئول = خودش)؛ تسک‌های خودش + تسک‌های `department` هم‌دپارتمانش را می‌بیند.
- تسک `private` فقط برای سازنده، مسئول، مدیر مجموعه و سوپروایزر همان دپارتمان (طبق Policy) قابل مشاهده است.

### تقویم

`GET /tasks/calendar?from=2026-12-01&to=2026-12-31` یا `?month=2026-12` (پیش‌فرض: ماه جاری).

خروجی: `{ data: { from, to, days: [ { date, total, done, overdue, priorities, tasks } ] } }` — فقط روزهای دارای تسک برگردانده می‌شوند. محاسبهٔ شمسی/میلادی سمت فرانت‌اند با `jalaali-js` انجام می‌شود.

### گروه‌بندی

`GET /tasks/grouped?by=priority|assignee&status=open|all|<status>` (پیش‌فرض `by=priority`, `status=open`).

```json
{ "data": { "by": "priority", "groups": [ { "key": "urgent", "tasks": [] } ] } }
```

## کامنت‌ها و پیوست‌ها

| متد | مسیر | توضیح |
| --- | --- | --- |
| `GET` | `/tasks/{task}/comments` | فهرست کامنت‌ها |
| `POST` | `/tasks/{task}/comments` | ثبت کامنت با `body` (حداکثر ۲۰۰۰ کاراکتر) |
| `DELETE` | `/comments/{comment}` | حذف کامنت توسط نویسنده یا مدیران مجاز |
| `GET` | `/tasks/{task}/attachments` | فهرست پیوست‌ها |
| `POST` | `/tasks/{task}/attachments` | آپلود فایل با فیلد `file` (چندبخشی) |
| `GET` | `/attachments/{attachment}/download` | دانلود فایل با احراز هویت |
| `DELETE` | `/attachments/{attachment}` | حذف پیوست |

**محدودیت پیوست:** حداکثر ۱۰ مگابایت (۱۰۲۴۰ کیلوبایت) با پسوندهای `pdf, jpg, jpeg, png, webp, doc, docx, xls, xlsx, zip`. فایل‌ها روی دیسک محلی برنامه (`storage/app/private`) ذخیره و فقط از طریق مسیر دانلود با احراز هویت ارائه می‌شوند.

## کاربران، دپارتمان‌ها و سازمان

| متد | مسیر | دسترسی | توضیح |
| --- | --- | --- | --- |
| `GET` | `/users` | `owner`, `supervisor` | فهرست کاربران فعال همراه `counts: { open, done, overdue }` |
| `GET` | `/users/{user}` | `owner`, `supervisor` | جزئیات کاربر و تسک‌های قابل مشاهده‌اش |
| `POST` | `/users` | `owner` | ساخت کاربر (`name`, `email`, `password`, `role`, `department_id`, `job_title`, `phone`, `is_active`) |
| `PATCH` | `/users/{user}` | `owner` | ویرایش کاربر (رمز اختیاری) |
| `PATCH` | `/users/{user}/toggle-active` | `owner` | فعال/غیرفعال‌کردن کاربر |
| `GET` | `/departments` | همه | فهرست دپارتمان‌ها همراه `users_count` و `open_tasks_count` |
| `POST` | `/departments` | `owner` | ساخت دپارتمان (`name`, `slug`, `description`, `sort_order`) |
| `PATCH` | `/departments/{department}` | `owner` | ویرایش دپارتمان |
| `DELETE` | `/departments/{department}` | `owner` | حذف دپارتمان بدون کاربر و تسک |
| `GET` | `/org` | همه | چارت سازمانی: `{ data: { owner, departments } }`؛ هر دپارتمان `active_users`، `users_count` و `open_tasks_count` دارد |

**نکات مدیریتی:**

- نقش‌های قابل تخصیص از طریق API: `supervisor` و `employee`. نقش `owner` ثابت و یکتا است و فقط از طریق بذرکار (`DatabaseSeeder`) ساخته می‌شود.
- حذف فیزیکی کاربر وجود ندارد؛ کاربران غیرفعال می‌شوند و از فهرست مسئولان/ورود کنار می‌روند.
- ورود کاربر غیرفعال رد می‌شود.

---

# افزوده‌های نسخهٔ ۲

- **چارت و دسترسی:** `GET /org` (درخت پویا در `data.tree` بر اساس `manager_id`)، فیلدهای `sections`, `manager_id`, `manager`, `can_report_direct` در کاربر؛ مسیرهای هر بخش با میدل‌ور `section:*` محافظت می‌شوند و بخش بسته ۴۰۳ می‌دهد. `GET /users/options` فهرست سبک کاربران فعال برای انتخاب‌گرهاست.
- **مجوز ارسال مستقیم:** `PATCH /users/{user}/direct-report` با `{ enabled, note? }` (مدیرعامل برای همه، مدیر برای شاخهٔ خودش) + ثبت رویداد در `direct_report_grants` و نمایش در `GET /users/{user}`.
- **گزارش‌ها:** `GET /reports?box=mine|inbox`، `POST /reports` (`title`, `body`, `task_id?`, `route`: `manager|manager_and_ceo|ceo_only`)، `GET /reports/{report}`؛ خلاصه‌ها: `GET /reports/summaries`، `POST /reports/summaries` (`title`, `body`, `report_ids[]`, `period_from?`, `period_to?`)، `GET /reports/summaries/{summary}`.
- **تیکت‌ها:** `GET/POST /tickets`، `GET /tickets/{ticket}`، `POST /tickets/{ticket}/reply`، `PATCH /tickets/{ticket}/close` (ایجاد فقط حسابدار؛ گیرندگان مدیران/مدیرعامل).
- **واگذاری/اشتراک/سافتدیلیت:** `POST /tasks/{task}/delegate` (`delegate_to_id`)، `POST /tasks/{task}/share` (`user_ids[]`)، `DELETE /tasks/{task}/share/{user}`، `GET /tasks/delegated`، `GET /tasks/trash` (فقط مدیرعامل)، `POST /tasks/{task}/restore`، `DELETE /tasks/{task}/force` (فقط مدیرعامل)، فیلتر `scope=shared`.
- **اعلان‌ها:** `GET /notifications` → `{ data: { count, items } }` (گزارش‌ها و تیکت‌های خوانده‌نشده).

---

# افزوده‌های نسخهٔ ۳

- **نقش‌ها (فقط مدیرعامل):** `GET/POST /roles`، `PATCH/DELETE /roles/{role}` با فیلدهای `name`, `slug?`, `description?`, `is_manager`, `can_create_tickets`, `permissions[]`؛ نقش‌های سیستمی قابل حذف نیستند و نقش «مدیرعامل» قابل ویرایش نیست.
- **کاربر چندنقشی:** `role_ids[]` در `POST/PATCH /users` (کنار سازگاری با `role` قدیمی)؛ `roles[]`, `can_create_tickets`, `sections[]`, `section_access`, `is_offboarded`, `left_at`, `offboard_note` در پاسخ کاربر. `section_access` اگر آرایه باشد جایگزین دسترسی نقش‌هاست و اگر `null` باشد اجتماع دسترسی نقش‌ها اعمال می‌شود.
- **خروج کارمند (فقط مدیرعامل):** `POST /users/{user}/offboard` با `{ reassign_to_id?, note? }` (در صورت وجود تسک باز، `reassign_to_id` اجباری است) → انتقال تسک‌های باز + ثبت `task_histories` + انتقال کاربر به خارج‌شده‌ها؛ `PATCH /users/{user}/toggle-active` کاربر خارج‌شده را بازمی‌گرداند.
- **فهرست خارج‌شده‌ها:** `GET /users/offboarded` (مدیرعامل همه؛ مدیر فقط شاخهٔ خودش).
- **آرشیو کارها:** `GET /users/{user}/archive` (مدیرعامل، خود کاربر، یا مدیرِ بالادست در شاخه) → `open_tasks`, `completed_tasks`, `reports`, `summaries`, `handovers`, `tickets`, `counts`.
- **دپارتمان‌ها:** دپارتمان `online-admin` به `online-sales` («فروش آنلاین») تغییر نام یافت.

---

# افزوده‌های نسخهٔ ۴

- **تیکت همگانی:** `POST /tickets` برای همهٔ کاربران فعال مجاز است؛ ورودی‌ها: `subject`, `body`, `category`, `priority`، `department_ids[]` (بخش‌ها)، `recipient_ids[]` (افراد، اختیاری) و `task_ids[]` (تسک‌های تگ‌شده، اختیاری، حداکثر ۱۰ و باید برای فرستنده قابل مشاهده باشند). حداقل یک بخش یا یک کاربر لازم است.
- اعضای فعال هر دپارتمان انتخاب‌شده به‌صورت خودکار گیرنده می‌شوند؛ هر کاربر با `department_id` همان دپارتمان هم تیکت را می‌بیند و می‌تواند پاسخ دهد. خروجی تیکت شامل `departments[]` و `tasks[]` (فقط تسک‌های قابل مشاهده برای بیننده) است.
- `ticket_departments` و `ticket_tasks` جداول جدید هستند؛ نقش سیستمی «کارمند» به‌طور پیش‌فرض دسترسی بخش «تیکت‌ها» را دارد.

---

# افزوده‌های نسخهٔ ۵

## تیکت‌های دامنه‌دار و گردش‌کار کامل

- **دامنه‌ها (فقط مدیرعامل):** `GET/POST /ticket-domains`، `PATCH/DELETE /ticket-domains/{domain}`؛ فیلدها: `name`, `slug?`, `description?`, `allow_all`, `is_active`, `sort_order`, `department_ids[]`, `role_ids[]`, `user_ids[]`. `GET` علاوه بر `data` شامل `meta.departments`، `meta.roles` و `meta.users` است.
- **مقصدهای مجاز:** `GET /tickets/targets` → `{ data: { can_send_all, departments[], users[], categories[], priorities[], statuses[] } }`. هر کاربر همیشه به دپارتمان خودش دسترسی دارد؛ سایر دپارتمان‌ها فقط از دامنه‌های فعالِ تخصیص‌یافته به کاربر یا نقش‌هایش. دپارتمان‌ها فیلد `is_high_priority` دارند (در `PATCH /departments/{department}`).
- **ایجاد تیکت:** `POST /tickets` با فیلدهای قبلی + `scope`: `selected|all`، `due_date?` (`Y-m-d`) و پیوست اختیاری `attachments[]` (هر فایل تا ۱۰MB، حداکثر ۵). `category` یکی از `financial|sales|warehouse|technical|administrative|other`، `priority` یکی از `low|medium|high|urgent`. `scope=all` فقط با دامنهٔ `allow_all` یا مدیرعامل.
- **کد پیگیری:** هر تیکت `code` یکتا به شکل `TK-000001` دارد.
- **فیلترها در `GET /tickets`:** `status`, `priority`, `category`, `department_id`, `creator_id`, `recipient_id`, `unread=1`, `q`, `from`, `to`, `due_from`, `due_to`, `sort=latest|oldest|priority`.
- **پاس‌دادن در همهٔ مراحل:** `POST /tickets/{ticket}/pass` با `{ to_user_ids?[], to_department_ids?[], to_all?, note? }`. پاس‌دادن محدود به دامنهٔ ساخت تیکت نیست و به هر فرد/دپارتمان/همه مجاز است؛ گیرندگان قبلی همچنان تیکت را می‌بینند و پاس‌دادن تیکت بسته آن را باز می‌کند.
- **تغییر وضعیت:** `PATCH /tickets/{ticket}/status` با `{ status: open|in_progress|answered|closed }` (سازنده، گیرنده یا مدیرعامل).
- **پیوست‌ها:** `POST /tickets/{ticket}/attachments` (`file`)، `GET /ticket-attachments/{attachment}/download`، `DELETE /ticket-attachments/{attachment}`؛ پیوست در `POST /tickets/{ticket}/reply` هم با `attachments[]` پشتیبانی می‌شود.
- پاسخ تیکت شامل `code`, `scope`, `due_date`, `attachments[]`, `transfers[]`, `events[]`, `can.pass` و `can.change_status` است.

## جدول کارهای روزانه (جدا از تسک‌های عادی)

- **قالب‌ها:** `GET /daily-tasks/templates` (همه)، `POST /daily-tasks/templates`، `PATCH /daily-tasks/templates/{template}`، `DELETE /daily-tasks/templates/{template}` (فقط مدیران/مدیرعامل). فیلدها: `title`, `description?`, `department_id?`, `priority`, `is_active`, `recurrence`: `daily|weekly|monthly`، `weekdays[]` (شمارهٔ روز هفته: ۰=یکشنبه … ۶=شنبه؛ برای هفتگی)، `day_of_month` (۱..۳۱ برای ماهانه)، `assignee_mode`: `fixed|rotation`، `start_date?`, `end_date?`, `user_ids[]` (ترتیب برای چرخش).
- **نمونه‌ها:** `GET /daily-tasks?date=YYYY-MM-DD` یا `?from=&to=` (حداکثر ۶۲ روز) و فیلترهای `scope=mine|all`, `user_id`, `template_id`. نمونه‌ها به‌صورت idempotent برای بازهٔ درخواستی تولید می‌شوند.
- **تکمیل:** `POST /daily-tasks/occurrences/{occurrence}/complete` با `{ status?: done|pending|skipped, note? }` (مسئول همان کار، مدیر یا مدیرعامل).
- **فرمان Artisan:** `php artisan daily-tasks:generate {--from=} {--to=}`.

## سلسله‌مراتب ارجاع تسک

- `TaskPolicy::assignTo` بر اساس سطح سازمانی (مدیرعامل > مدیر > کارمند) و درخت `manager_id` اعمال می‌شود: هر کاربر فقط خودش؛ مدیر فقط زیرمجموعهٔ خودش با سطح پایین‌تر (نه بالادست، نه هم‌رده، نه خارج از شاخه)؛ مدیرعامل همه. همین قاعده در ویرایش مسئول و واگذاری (`delegateTo`) هم برقرار است.
- `GET /tasks/assignable-users` فهرست کاربران مجاز برای ارجاع به کاربر فعلی را برمی‌گرداند.
- بخش دسترسی `daily_tasks` به بخش‌ها اضافه شده و همهٔ نقش‌های سیستمی به‌صورت پیش‌فرض دسترسی `tickets` و `daily_tasks` دارند.
