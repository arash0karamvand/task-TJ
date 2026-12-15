<?php

namespace Database\Seeders;

use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;

class TaskSeeder extends Seeder
{
    public function run(): void
    {
        if (Task::query()->exists()) {
            return;
        }

        $owner = User::where('email', 'owner@takhtjamshid.ir')->firstOrFail();
        $supervisor = User::where('email', 'supervisor@takhtjamshid.ir')->firstOrFail();
        $sales = User::where('email', 'sales@takhtjamshid.ir')->firstOrFail();
        $warehouse = User::where('email', 'warehouse@takhtjamshid.ir')->firstOrFail();
        $accounting = User::where('email', 'accounting@takhtjamshid.ir')->firstOrFail();
        $admin = User::where('email', 'admin@takhtjamshid.ir')->firstOrFail();

        $today = now()->startOfDay();

        $records = [
            [
                'title' => 'پیگیری سفارش حضوری مشتری آقای رضایی',
                'description' => 'سفارش ثبت‌شده را تا مرحلهٔ تحویل پیگیری کنید و نتیجه را به مشتری اطلاع دهید.',
                'priority' => Task::PRIORITY_URGENT,
                'status' => Task::STATUS_IN_PROGRESS,
                'assignee' => $sales,
                'creator' => $supervisor,
                'due_offset' => 0,
                'due_time' => '10:00',
            ],
            [
                'title' => 'هماهنگی ارسال بار به انبار مرکزی',
                'description' => 'محمولهٔ فروش امروز قبل از ساعت ۱۴ به انبار تحویل داده شود.',
                'priority' => Task::PRIORITY_HIGH,
                'status' => Task::STATUS_TODO,
                'assignee' => $warehouse,
                'creator' => $supervisor,
                'due_offset' => 1,
                'due_time' => '09:00',
            ],
            [
                'title' => 'کنترل موجودی قفسه ۳',
                'description' => 'موجودی اقلام پرفروش را شمارش و در صورت کمبود به مدیر فروش اطلاع دهید.',
                'priority' => Task::PRIORITY_MEDIUM,
                'status' => Task::STATUS_TODO,
                'assignee' => $warehouse,
                'creator' => $supervisor,
                'due_offset' => 1,
                'due_time' => '12:30',
            ],
            [
                'title' => 'صدور فاکتور فروش نقدی',
                'description' => 'فاکتور سفارش شمارهٔ ۱۸۴۲ صادر و نسخهٔ مشتری ارسال شود.',
                'priority' => Task::PRIORITY_HIGH,
                'status' => Task::STATUS_TODO,
                'assignee' => $accounting,
                'creator' => $supervisor,
                'due_offset' => 0,
                'due_time' => '16:00',
            ],
            [
                'title' => 'تسویه‌حساب با تأمین‌کننده',
                'description' => 'مانده حساب تأمین‌کنندهٔ لوازم اداری با اسناد مقایسه شود.',
                'priority' => Task::PRIORITY_MEDIUM,
                'status' => Task::STATUS_IN_PROGRESS,
                'assignee' => $accounting,
                'creator' => $supervisor,
                'due_offset' => 3,
            ],
            [
                'title' => 'به‌روزرسانی لیست قیمت‌ها',
                'description' => 'قیمت‌های جدید محصولات پرفروش در سیستم ثبت شود.',
                'priority' => Task::PRIORITY_MEDIUM,
                'status' => Task::STATUS_TODO,
                'assignee' => $sales,
                'creator' => $supervisor,
                'due_offset' => 2,
            ],
            [
                'title' => 'پاسخ به تیکت‌های سایت',
                'description' => 'تیکت‌های باز امروز بررسی و پاسخ داده شوند.',
                'priority' => Task::PRIORITY_LOW,
                'status' => Task::STATUS_TODO,
                'assignee' => $admin,
                'creator' => $supervisor,
                'due_offset' => 1,
            ],
            [
                'title' => 'گزارش فروش هفتگی',
                'description' => 'گزارش فروش حضوری هفتهٔ جاری آماده و به مدیر مجموعه ارائه شود.',
                'priority' => Task::PRIORITY_HIGH,
                'status' => Task::STATUS_TODO,
                'assignee' => $supervisor,
                'creator' => $owner,
                'due_offset' => 1,
                'due_time' => '11:00',
            ],
            [
                'title' => 'بازبینی قرارداد نمایندگی',
                'description' => 'بندهای مالی قرارداد نمایندگی جدید بررسی و پیشنهاد اصلاحی آماده شود.',
                'priority' => Task::PRIORITY_HIGH,
                'status' => Task::STATUS_TODO,
                'assignee' => $owner,
                'creator' => $owner,
                'due_offset' => 2,
            ],
            [
                'title' => 'چیدمان ویترین فروشگاه',
                'description' => 'ویترین با محصولات جدید بازچینی شد.',
                'priority' => Task::PRIORITY_LOW,
                'status' => Task::STATUS_DONE,
                'assignee' => $sales,
                'creator' => $supervisor,
                'due_offset' => -1,
                'completed_offset' => -1,
            ],
            [
                'title' => 'رفع اختلاف فاکتور مشتری',
                'description' => 'اختلاف مبلغ فاکتور مشتری با سوابق پرداخت بررسی شود.',
                'priority' => Task::PRIORITY_URGENT,
                'status' => Task::STATUS_TODO,
                'assignee' => $accounting,
                'creator' => $supervisor,
                'due_offset' => -2,
            ],
            [
                'title' => 'ثبت رسید انبار',
                'description' => 'رسید محمولهٔ ورودی امروز در سامانه ثبت شد.',
                'priority' => Task::PRIORITY_HIGH,
                'status' => Task::STATUS_DONE,
                'assignee' => $warehouse,
                'creator' => $supervisor,
                'due_offset' => 0,
                'completed_offset' => 0,
            ],
            [
                'title' => 'بررسی تخفیف ویژه مشتری VIP',
                'description' => 'درخواست تخفیف مشتری خاص؛ جزئیات باید محرمانه بماند.',
                'priority' => Task::PRIORITY_HIGH,
                'status' => Task::STATUS_TODO,
                'assignee' => $sales,
                'creator' => $supervisor,
                'due_offset' => 1,
                'visibility' => Task::VISIBILITY_PRIVATE,
            ],
            [
                'title' => 'تماس با مشتریان قدیمی',
                'description' => 'فهرست مشتریان شش ماه گذشته برای پیشنهاد فروش تماس بگیرید.',
                'priority' => Task::PRIORITY_MEDIUM,
                'status' => Task::STATUS_TODO,
                'assignee' => $sales,
                'creator' => $sales,
                'due_offset' => 1,
            ],
            [
                'title' => 'آماده‌سازی گزارش مدیریتی',
                'description' => 'خلاصهٔ عملکرد هفته برای جلسهٔ مدیران آماده شود.',
                'priority' => Task::PRIORITY_URGENT,
                'status' => Task::STATUS_TODO,
                'assignee' => $admin,
                'creator' => $owner,
                'due_offset' => 0,
                'due_time' => '14:00',
            ],
            [
                'title' => 'به‌روزرسانی اطلاعات کالاها در سامانه',
                'description' => 'تصاویر و مشخصات فنی محصولات جدید بارگذاری شود.',
                'priority' => Task::PRIORITY_LOW,
                'status' => Task::STATUS_TODO,
                'assignee' => $admin,
                'creator' => $supervisor,
                'due_offset' => 4,
            ],
        ];

        $tasks = [];

        foreach ($records as $record) {
            $dueDate = $record['due_offset'] === null
                ? null
                : $today->copy()->addDays($record['due_offset'])->toDateString();

            $completedAt = isset($record['completed_offset'])
                ? $today->copy()->addDays($record['completed_offset'])->setTime(15, 0)
                : null;

            $tasks[$record['title']] = Task::create([
                'title' => $record['title'],
                'description' => $record['description'] ?? null,
                'priority' => $record['priority'],
                'status' => $record['status'],
                'assignee_id' => $record['assignee']->id,
                'creator_id' => $record['creator']->id,
                'department_id' => $record['assignee']->department_id,
                'due_date' => $dueDate,
                'due_time' => $record['due_time'] ?? null,
                'visibility' => $record['visibility'] ?? Task::VISIBILITY_DEPARTMENT,
                'completed_at' => $completedAt,
            ]);
        }

        $firstTask = $tasks['پیگیری سفارش حضوری مشتری آقای رضایی'];

        $firstTask->comments()->create([
            'user_id' => $supervisor->id,
            'body' => 'این سفارش برای مشتری قدیمی مهم است؛ لطفاً تا پایان امروز تعیین تکلیف شود.',
        ]);

        $firstTask->comments()->create([
            'user_id' => $sales->id,
            'body' => 'با انبار هماهنگ شد؛ منتظر تأیید ارسال هستیم.',
        ]);

        $tasks['صدور فاکتور فروش نقدی']->comments()->create([
            'user_id' => $accounting->id,
            'body' => 'اطلاعات پرداخت مشتری دریافت شد و در حال صدور فاکتور هستم.',
        ]);

        $tasks['هماهنگی ارسال بار به انبار مرکزی']->comments()->create([
            'user_id' => $warehouse->id,
            'body' => 'فضای تخلیهٔ بار برای فردا صبح رزرو شد.',
        ]);
    }
}
