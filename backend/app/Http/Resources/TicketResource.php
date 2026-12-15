<?php

namespace App\Http\Resources;

use App\Models\Task;
use App\Models\Ticket;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TicketResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();

        return [
            'id' => $this->id,
            'subject' => $this->subject,
            'body' => $this->body,
            'category' => $this->category,
            'category_label' => match ($this->category) {
                'financial' => 'مالی',
                'sales' => 'فروش',
                default => 'سایر',
            },
            'priority' => $this->priority,
            'priority_label' => match ($this->priority) {
                'high' => 'بالا',
                'low' => 'پایین',
                default => 'متوسط',
            },
            'status' => $this->status,
            'status_label' => match ($this->status) {
                Ticket::STATUS_ANSWERED => 'پاسخ داده شده',
                Ticket::STATUS_CLOSED => 'بسته شده',
                default => 'باز',
            },
            'closed_at' => $this->closed_at?->toIso8601String(),
            'creator_id' => $this->creator_id,
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? new UserResource($this->creator) : null),
            'recipients' => $this->whenLoaded('recipients', fn () => $this->recipients->map(fn ($recipient) => [
                'user_id' => $recipient->user_id,
                'read_at' => $recipient->read_at?->toIso8601String(),
                'user' => $recipient->user ? [
                    'id' => $recipient->user->id,
                    'name' => $recipient->user->name,
                    'role' => $recipient->user->role,
                    'role_label' => match ($recipient->user->role) {
                        'owner' => 'مدیرعامل',
                        'supervisor' => 'مدیر',
                        default => 'کارمند',
                    },
                ] : null,
            ])->values()),
            'departments' => $this->whenLoaded('departmentRecipients', fn () => $this->departmentRecipients->map(fn ($item) => [
                'id' => $item->department_id,
                'name' => $item->department?->name,
                'slug' => $item->department?->slug,
            ])->filter(fn ($item) => $item['name'] !== null)->values()),
            'tasks' => $this->whenLoaded('taskTags', function () use ($user) {
                return $this->taskTags
                    ->map(fn ($tag) => $tag->task)
                    ->filter(fn ($task) => $task instanceof Task && ($user?->can('view', $task) ?? false))
                    ->map(fn (Task $task) => [
                        'id' => $task->id,
                        'title' => $task->title,
                        'status' => $task->status,
                        'status_label' => match ($task->status) {
                            Task::STATUS_IN_PROGRESS => 'در حال انجام',
                            Task::STATUS_DONE => 'انجام‌شده',
                            Task::STATUS_CANCELED => 'لغو‌شده',
                            default => 'در انتظار',
                        },
                        'priority' => $task->priority,
                        'priority_label' => match ($task->priority) {
                            Task::PRIORITY_URGENT => 'فوری',
                            Task::PRIORITY_HIGH => 'بالا',
                            Task::PRIORITY_MEDIUM => 'متوسط',
                            default => 'پایین',
                        },
                        'is_delegated' => $task->isDelegated(),
                        'is_overdue' => $task->isOverdue(),
                    ])
                    ->values();
            }),
            'replies' => $this->whenLoaded('replies', fn () => $this->replies->map(fn ($reply) => [
                'id' => $reply->id,
                'body' => $reply->body,
                'user_id' => $reply->user_id,
                'user' => $reply->user ? [
                    'id' => $reply->user->id,
                    'name' => $reply->user->name,
                    'role' => $reply->user->role,
                    'role_label' => match ($reply->user->role) {
                        'owner' => 'مدیرعامل',
                        'supervisor' => 'مدیر',
                        default => 'کارمند',
                    },
                ] : null,
                'created_at' => $reply->created_at?->toIso8601String(),
            ])->values()),
            'replies_count' => $this->whenCounted('replies'),
            'can' => [
                'reply' => $this->status !== Ticket::STATUS_CLOSED && ($user?->can('reply', $this->resource) ?? false),
                'close' => $this->status !== Ticket::STATUS_CLOSED && ($user?->can('close', $this->resource) ?? false),
            ],
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
