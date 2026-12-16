<?php

namespace App\Http\Resources;

use App\Models\DailyTaskOccurrence;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DailyTaskOccurrenceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        /** @var DailyTaskOccurrence $this */
        return [
            'id' => $this->id,
            'template_id' => $this->daily_task_template_id,
            'user_id' => $this->user_id,
            'due_date' => $this->due_date?->format('Y-m-d'),
            'status' => $this->status,
            'status_label' => match ($this->status) {
                DailyTaskOccurrence::STATUS_DONE => 'انجام‌شده',
                DailyTaskOccurrence::STATUS_SKIPPED => 'رد شده',
                default => 'در انتظار',
            },
            'completed_at' => $this->completed_at?->toIso8601String(),
            'completed_by_id' => $this->completed_by_id,
            'note' => $this->note,
            'template' => $this->whenLoaded('template', fn () => [
                'id' => $this->template->id,
                'title' => $this->template->title,
                'description' => $this->template->description,
                'priority' => $this->template->priority,
                'priority_label' => match ($this->template->priority) {
                    'high' => 'بالا',
                    'low' => 'پایین',
                    default => 'متوسط',
                },
                'recurrence' => $this->template->recurrence,
                'assignee_mode' => $this->template->assignee_mode,
                'department' => $this->template->relationLoaded('department') && $this->template->department ? [
                    'id' => $this->template->department->id,
                    'name' => $this->template->department->name,
                ] : null,
            ]),
            'user' => $this->whenLoaded('user', fn () => [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'job_title' => $this->user->job_title,
                'department_id' => $this->user->department_id,
            ]),
            'completed_by' => $this->whenLoaded('completedBy', fn () => $this->completedBy ? [
                'id' => $this->completedBy->id,
                'name' => $this->completedBy->name,
            ] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
