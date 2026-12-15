<?php

namespace App\Policies;

use App\Models\Role;
use App\Models\User;

class RolePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isOwner();
    }

    public function create(User $user): bool
    {
        return $user->isOwner();
    }

    public function update(User $user, Role $role): bool
    {
        return $user->isOwner() && ! $role->isOwnerRole();
    }

    public function delete(User $user, Role $role): bool
    {
        return $user->isOwner() && ! $role->isOwnerRole() && ! $role->is_system;
    }
}
