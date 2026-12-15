<?php

namespace App\Http\Resources;

use App\Models\Task;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();

        return [
            'id' => $this->id,
            'title' => $this->title,
            'description' => $this->description,
            'priority' => $this->priority,
            'priority_label' => match ($this->priority) {
                Task::PRIORITY_URGENT => 'فوری',
                Task::PRIORITY_HIGH => 'بالا',
                Task::PRIORITY_MEDIUM => 'متوسط',
                default => 'پایین',
            },
            'status' => $this->status,
            'status_label' => match ($this->status) {
                Task::STATUS_IN_PROGRESS => 'در حال انجام',
                Task::STATUS_DONE => 'انجام‌شده',
                Task::STATUS_CANCELED => 'لغو‌شده',
                default => 'در انتظار',
            },
            'visibility' => $this->visibility,
            'assignee_id' => $this->assignee_id,
            'creator_id' => $this->creator_id,
            'department_id' => $this->department_id,
            'assignee' => $this->whenLoaded('assignee', fn () => new UserResource($this->assignee)),
            'creator' => $this->whenLoaded('creator', fn () => new UserResource($this->creator)),
            'department' => $this->whenLoaded('department', fn () => new DepartmentResource($this->department)),
            'due_date' => $this->due_date?->format('Y-m-d'),
            'due_time' => $this->due_time ? substr((string) $this->due_time, 0, 5) : null,
            'completed_at' => $this->completed_at?->toIso8601String(),
            'is_overdue' => $this->isOverdue(),
            'is_delegated' => $this->isDelegated(),
            'delegated_at' => $this->delegated_at?->toIso8601String(),
            'delegated_by_id' => $this->delegated_by_id,
            'delegated_to_id' => $this->delegated_to_id,
            'delegated_by' => $this->whenLoaded('delegatedBy', fn () => $this->delegatedBy ? new UserResource($this->delegatedBy) : null),
            'delegated_to' => $this->whenLoaded('delegatedTo', fn () => $this->delegatedTo ? new UserResource($this->delegatedTo) : null),
            'delegated_from' => $this->whenLoaded('delegatedFrom', fn () => $this->delegatedFrom ? [
                'id' => $this->delegatedFrom->id,
                'title' => $this->delegatedFrom->title,
            ] : null),
            'shares' => $this->whenLoaded('shares', fn () => $this->shares->map(fn ($share) => [
                'id' => $share->id,
                'user_id' => $share->user_id,
                'user' => $share->user ? (new UserResource($share->user))->resolve($request) : null,
            ])->values()),
            'trashed' => $this->trashed(),
            'deleted_at' => $this->deleted_at?->toIso8601String(),
            'comments_count' => $this->whenCounted('comments'),
            'comments' => $this->whenLoaded('comments', fn () => TaskCommentResource::collection($this->comments)),
            'attachments' => $this->whenLoaded('attachments', fn () => TaskAttachmentResource::collection($this->attachments)),
            'can' => [
                'update' => ! $this->trashed() && ($user?->can('update', $this->resource) ?? false),
                'update_status' => ! $this->trashed() && ($user?->can('updateStatus', $this->resource) ?? false),
                'delete' => ! $this->trashed() && ($user?->can('delete', $this->resource) ?? false),
                'set_visibility' => ! $this->trashed() && ($user?->can('setVisibility', $this->resource) ?? false),
                'delegate' => ! $this->trashed() && ($user?->can('delegate', $this->resource) ?? false),
                'share' => ! $this->trashed() && ($user?->can('share', $this->resource) ?? false),
                'restore' => $this->trashed() && ($user?->can('restore', $this->resource) ?? false),
                'force_delete' => $this->trashed() && ($user?->can('forceDelete', $this->resource) ?? false),
            ],
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
