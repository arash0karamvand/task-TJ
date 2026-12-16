<?php

namespace App\Http\Resources;

use App\Models\Task;
use App\Models\Ticket;
use App\Models\TicketAttachment;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TicketResource extends JsonResource
{
    private function attachmentPayload(TicketAttachment $attachment): array
    {
        return [
            'id' => $attachment->id,
            'ticket_id' => $attachment->ticket_id,
            'ticket_reply_id' => $attachment->ticket_reply_id,
            'user_id' => $attachment->user_id,
            'original_name' => $attachment->original_name,
            'mime_type' => $attachment->mime_type,
            'size' => $attachment->size,
            'user' => $attachment->user ? $this->simpleUser($attachment->user) : null,
            'created_at' => $attachment->created_at?->toIso8601String(),
        ];
    }

    private function simpleUser(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'role' => $user->role,
            'role_label' => $user->isOwner() ? 'مدیرعامل' : ($user->isManager() ? 'مدیر' : 'کارمند'),
        ];
    }

    public function toArray(Request $request): array
    {
        $user = $request->user();

        return [
            'id' => $this->id,
            'code' => $this->code,
            'subject' => $this->subject,
            'body' => $this->body,
            'category' => $this->category,
            'category_label' => Ticket::categoryLabel((string) $this->category),
            'priority' => $this->priority,
            'priority_label' => Ticket::priorityLabel((string) $this->priority),
            'scope' => $this->scope,
            'due_date' => $this->due_date?->format('Y-m-d'),
            'status' => $this->status,
            'status_label' => Ticket::statusLabel((string) $this->status),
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
                    'role_label' => $recipient->user->isOwner() ? 'مدیرعامل' : ($recipient->user->isManager() ? 'مدیر' : 'کارمند'),
                    'job_title' => $recipient->user->job_title,
                ] : null,
            ])->values()),
            'departments' => $this->whenLoaded('departmentRecipients', fn () => $this->departmentRecipients->map(fn ($item) => [
                'id' => $item->department_id,
                'name' => $item->department?->name,
                'slug' => $item->department?->slug,
                'is_high_priority' => (bool) ($item->department?->is_high_priority ?? false),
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
            'attachments' => $this->whenLoaded('attachments', fn () => $this->attachments
                ->whereNull('ticket_reply_id')
                ->values()
                ->map(fn (TicketAttachment $attachment) => $this->attachmentPayload($attachment))),
            'replies' => $this->whenLoaded('replies', fn () => $this->replies->map(fn ($reply) => [
                'id' => $reply->id,
                'body' => $reply->body,
                'user_id' => $reply->user_id,
                'user' => $reply->user ? [
                    'id' => $reply->user->id,
                    'name' => $reply->user->name,
                    'role' => $reply->user->role,
                    'role_label' => $reply->user->isOwner() ? 'مدیرعامل' : ($reply->user->isManager() ? 'مدیر' : 'کارمند'),
                ] : null,
                'attachments' => $reply->relationLoaded('attachments')
                    ? $reply->attachments->map(fn (TicketAttachment $attachment) => $this->attachmentPayload($attachment))->values()
                    : [],
                'created_at' => $reply->created_at?->toIso8601String(),
            ])->values()),
            'transfers' => $this->whenLoaded('transfers', fn () => $this->transfers->map(fn ($transfer) => [
                'id' => $transfer->id,
                'from_user_id' => $transfer->from_user_id,
                'from_user' => $transfer->fromUser ? $this->simpleUser($transfer->fromUser) : null,
                'to_user_id' => $transfer->to_user_id,
                'to_user' => $transfer->toUser ? $this->simpleUser($transfer->toUser) : null,
                'to_department_id' => $transfer->to_department_id,
                'to_department' => $transfer->toDepartment ? [
                    'id' => $transfer->toDepartment->id,
                    'name' => $transfer->toDepartment->name,
                    'slug' => $transfer->toDepartment->slug,
                ] : null,
                'to_all' => $transfer->to_all,
                'note' => $transfer->note,
                'created_at' => $transfer->created_at?->toIso8601String(),
            ])->values()),
            'events' => $this->whenLoaded('events', fn () => $this->events->map(fn ($event) => [
                'id' => $event->id,
                'type' => $event->type,
                'description' => $event->description,
                'payload' => $event->payload,
                'user' => $event->user ? $this->simpleUser($event->user) : null,
                'created_at' => $event->created_at?->toIso8601String(),
            ])->values()),
            'replies_count' => $this->whenCounted('replies'),
            'can' => [
                'reply' => $this->status !== Ticket::STATUS_CLOSED && ($user?->can('reply', $this->resource) ?? false),
                'close' => $this->status !== Ticket::STATUS_CLOSED && ($user?->can('close', $this->resource) ?? false),
                'pass' => $user?->can('pass', $this->resource) ?? false,
                'change_status' => $user?->can('changeStatus', $this->resource) ?? false,
            ],
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
