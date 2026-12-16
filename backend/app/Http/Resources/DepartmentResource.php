<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DepartmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'sort_order' => $this->sort_order,
            'is_high_priority' => (bool) $this->is_high_priority,
            'users_count' => $this->when(isset($this->users_count), fn () => (int) $this->users_count),
            'open_tasks_count' => $this->when(isset($this->open_tasks_count), fn () => (int) $this->open_tasks_count),
            'users' => $this->whenLoaded('users', fn () => UserResource::collection($this->users)),
            'active_users' => $this->whenLoaded('activeUsers', fn () => UserResource::collection($this->activeUsers)),
        ];
    }
}
