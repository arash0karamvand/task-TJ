<?php

namespace App\Http\Resources;

use App\Models\DailyTaskTemplate;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DailyTaskTemplateResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        /** @var DailyTaskTemplate $this */
        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description,
            'department_id' => $this->department_id,
            'department' => $this->whenLoaded('department', fn () => $this->department ? [
                'id' => $this->department->id,
                'name' => $this->department->name,
                'slug' => $this->department->slug,
            ] : null),
            'priority' => $this->priority,
            'priority_label' => match ($this->priority) {
                'high' => 'بالا',
                'low' => 'پایین',
                default => 'متوسط',
            },
            'is_active' => (bool) $this->is_active,
            'recurrence' => $this->recurrence,
            'recurrence_label' => match ($this->recurrence) {
                'weekly' => 'هفتگی',
                'monthly' => 'ماهانه',
                default => 'روزانه',
            },
            'weekdays' => $this->weekdays ?? [],
            'day_of_month' => $this->day_of_month,
            'assignee_mode' => $this->assignee_mode,
            'assignee_mode_label' => $this->assignee_mode === 'rotation' ? 'چرخشی' : 'ثابت',
            'start_date' => $this->start_date?->format('Y-m-d'),
            'end_date' => $this->end_date?->format('Y-m-d'),
            'users' => $this->whenLoaded('users', fn () => $this->users->map(fn ($user) => [
                'id' => $user->id,
                'name' => $user->name,
                'job_title' => $user->job_title,
                'department_id' => $user->department_id,
                'pivot' => ['sort_order' => (int) ($user->pivot->sort_order ?? 0)],
            ])->values()),
            'created_by_id' => $this->created_by_id,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
