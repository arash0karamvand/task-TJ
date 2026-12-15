<?php

namespace App\Http\Resources;

use App\Models\Report;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ReportResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'body' => $this->body,
            'route' => $this->route,
            'route_label' => match ($this->route) {
                Report::ROUTE_MANAGER_AND_CEO => 'مدیر و مدیرعامل',
                Report::ROUTE_CEO_ONLY => 'فقط مدیرعامل',
                default => 'مدیر مستقیم',
            },
            'basis' => $this->basis,
            'basis_label' => match ($this->basis) {
                Report::BASIS_TASK_FROM_OWNER => 'ارجاع مستقیم تسک توسط مدیرعامل',
                Report::BASIS_DIRECT_PERMISSION => 'مجوز ارسال مستقیم به مدیرعامل',
                Report::BASIS_STAFF => 'گزارش مستقیم ستادی',
                default => null,
            },
            'author_id' => $this->author_id,
            'author' => $this->whenLoaded('author', fn () => $this->author ? new UserResource($this->author) : null),
            'task_id' => $this->task_id,
            'task' => $this->whenLoaded('task', fn () => $this->task ? [
                'id' => $this->task->id,
                'title' => $this->task->title,
                'trashed' => $this->task->trashed(),
            ] : null),
            'manager_id' => $this->manager_id,
            'manager' => $this->whenLoaded('manager', fn () => $this->manager ? new UserResource($this->manager) : null),
            'department' => $this->whenLoaded('department', fn () => $this->department ? new DepartmentResource($this->department) : null),
            'summary_id' => $this->summary_id,
            'summary' => $this->whenLoaded('summary', fn () => $this->summary ? [
                'id' => $this->summary->id,
                'title' => $this->summary->title,
            ] : null),
            'recipients' => $this->whenLoaded('recipients', fn () => $this->recipients->map(fn ($recipient) => [
                'user_id' => $recipient->user_id,
                'role' => $recipient->role,
                'read_at' => $recipient->read_at?->toIso8601String(),
                'user' => $recipient->user ? [
                    'id' => $recipient->user->id,
                    'name' => $recipient->user->name,
                    'role' => $recipient->user->role,
                ] : null,
            ])->values()),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
