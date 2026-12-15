<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RoleResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'slug' => $this->slug,
            'description' => $this->description,
            'is_manager' => (bool) $this->is_manager,
            'can_create_tickets' => (bool) $this->can_create_tickets,
            'permissions' => $this->resource->permissions ?? [],
            'is_system' => (bool) $this->is_system,
            'is_owner_role' => $this->resource->isOwnerRole(),
            'users_count' => $this->whenCounted('users'),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
