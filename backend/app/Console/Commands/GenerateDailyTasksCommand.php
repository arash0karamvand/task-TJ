<?php

namespace App\Console\Commands;

use App\Services\DailyTaskService;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;

class GenerateDailyTasksCommand extends Command
{
    protected $signature = 'daily-tasks:generate {--from= : تاریخ شروع YYYY-MM-DD} {--to= : تاریخ پایان YYYY-MM-DD}';

    protected $description = 'تولید نمونه‌های جدول کارهای روزانه برای یک بازهٔ تاریخ (پیش‌فرض: امروز)';

    public function handle(DailyTaskService $service): int
    {
        $from = Carbon::createFromFormat('Y-m-d', $this->option('from') ?: now()->toDateString())->startOfDay();
        $to = Carbon::createFromFormat('Y-m-d', $this->option('to') ?: $from->toDateString())->startOfDay();

        if ($from->gt($to)) {
            $this->error('تاریخ شروع نباید بعد از تاریخ پایان باشد.');
            return self::FAILURE;
        }

        $service->syncRange($from, $to);
        $this->info("Daily tasks generated for {$from->toDateString()} .. {$to->toDateString()}.");

        return self::SUCCESS;
    }
}
