<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'role' => $this->role,
            'role_label' => match ($this->role) {
                User::ROLE_OWNER => 'مدیرعامل',
                User::ROLE_SUPERVISOR => 'مدیر',
                default => 'کارمند',
            },
            'roles' => $this->whenLoaded('roles', fn () => $this->roles->map(fn ($role) => [
                'id' => $role->id,
                'name' => $role->name,
                'slug' => $role->slug,
                'is_manager' => (bool) $role->is_manager,
                'can_create_tickets' => (bool) $role->can_create_tickets,
            ])->values()),
            'can_create_tickets' => $this->resource->canCreateTickets(),
            'department_id' => $this->department_id,
            'department' => $this->whenLoaded('department', fn () => new DepartmentResource($this->department)),
            'manager_id' => $this->manager_id,
            'manager' => $this->whenLoaded('manager', fn () => $this->manager ? [
                'id' => $this->manager->id,
                'name' => $this->manager->name,
                'role' => $this->manager->role,
                'role_label' => match ($this->manager->role) {
                    User::ROLE_OWNER => 'مدیرعامل',
                    User::ROLE_SUPERVISOR => 'مدیر',
                    default => 'کارمند',
                },
            ] : null),
            'job_title' => $this->job_title,
            'phone' => $this->phone,
            'is_active' => (bool) $this->is_active,
            'is_offboarded' => $this->left_at !== null,
            'left_at' => $this->left_at?->toIso8601String(),
            'offboard_note' => $this->offboard_note,
            'offboarded_by' => $this->whenLoaded('offboardedBy', fn () => $this->offboardedBy ? [
                'id' => $this->offboardedBy->id,
                'name' => $this->offboardedBy->name,
            ] : null),
            'sections' => $this->resource->sections(),
            'section_access' => $this->section_access,
            'can_report_direct' => (bool) $this->can_report_direct,
            'reports_count' => $this->whenCounted('authoredReports'),
            'counts' => $this->when(
                isset($this->open_tasks_count) || isset($this->done_tasks_count) || isset($this->overdue_tasks_count),
                fn () => [
                    'open' => (int) ($this->open_tasks_count ?? 0),
                    'done' => (int) ($this->done_tasks_count ?? 0),
                    'overdue' => (int) ($this->overdue_tasks_count ?? 0),
                ],
            ),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
