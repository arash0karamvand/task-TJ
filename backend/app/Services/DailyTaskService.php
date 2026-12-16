<?php

namespace App\Services;

use App\Models\DailyTaskOccurrence;
use App\Models\DailyTaskTemplate;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

class DailyTaskService
{
    public const MAX_RANGE_DAYS = 62;

    public function syncRange(Carbon $from, Carbon $to): void
    {
        $from = $from->copy()->startOfDay();
        $to = $to->copy()->startOfDay();

        if ($from->gt($to)) {
            return;
        }

        if ($from->diffInDays($to) > self::MAX_RANGE_DAYS) {
            $to = $from->copy()->addDays(self::MAX_RANGE_DAYS);
        }

        $templates = DailyTaskTemplate::query()
            ->where('is_active', true)
            ->with(['users' => fn ($q) => $q->where('users.is_active', true)->whereNull('users.left_at')])
            ->get();

        foreach ($templates as $template) {
            $users = $template->users;
            if ($users->isEmpty()) {
                continue;
            }

            $cursor = $from->copy();
            $start = $template->start_date?->startOfDay();
            if ($start && $cursor->lt($start)) {
                $cursor = $start->copy();
            }

            $limit = $to->copy();
            $end = $template->end_date?->startOfDay();
            if ($end && $limit->gt($end)) {
                $limit = $end->copy();
            }

            while ($cursor->lte($limit)) {
                if ($this->matchesRecurrence($template, $cursor)) {
                    foreach ($this->assigneesForDate($template, $users, $cursor) as $assignee) {
                        DailyTaskOccurrence::query()->firstOrCreate(
                            [
                                'daily_task_template_id' => $template->id,
                                'user_id' => $assignee->id,
                                'due_date' => $cursor->toDateString(),
                            ],
                            ['status' => DailyTaskOccurrence::STATUS_PENDING]
                        );
                    }
                }

                $cursor->addDay();
            }
        }
    }

    public function matchesRecurrence(DailyTaskTemplate $template, Carbon $date): bool
    {
        return match ($template->recurrence) {
            'weekly' => in_array((int) $date->dayOfWeek, array_map('intval', $template->weekdays ?? []), true),
            'monthly' => (int) $date->day === (int) $template->day_of_month,
            default => true,
        };
    }

    /**
     * @param  Collection<int, \App\Models\User>  $users
     * @return array<int, \App\Models\User>
     */
    public function assigneesForDate(DailyTaskTemplate $template, Collection $users, Carbon $date): array
    {
        $ordered = $users->values();
        if ($ordered->isEmpty()) {
            return [];
        }

        if ($template->assignee_mode !== 'rotation' || $ordered->count() === 1) {
            return $ordered->all();
        }

        $anchor = $template->start_date ? $template->start_date->copy()->startOfDay() : $template->created_at->copy()->startOfDay();
        $diff = $anchor->diffInDays($date->copy()->startOfDay(), false);
        $index = (($diff % $ordered->count()) + $ordered->count()) % $ordered->count();

        return [$ordered[$index]];
    }
}
