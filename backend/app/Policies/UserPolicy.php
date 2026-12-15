<?php

namespace App\Policies;

use App\Models\User;

class UserPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isManager();
    }

    public function view(User $user, User $target): bool
    {
        if ($user->isOwner()) {
            return true;
        }

        if ($user->isSupervisor()) {
            return in_array((int) $target->id, $user->subtreeIds(), true);
        }

        return false;
    }

    public function create(User $user): bool
    {
        return $user->isOwner();
    }

    public function update(User $user, User $target): bool
    {
        return $user->isOwner();
    }

    public function toggleActive(User $user, User $target): bool
    {
        return $user->isOwner() && ! $target->isOwner();
    }

    /**
     * مدیرعامل برای هر کاربر، و مدیر برای اعضای شاخهٔ خودش، می‌تواند مجوز
     * «ارسال مستقیم گزارش به مدیرعامل» را روشن/خاموش کند.
     */
    public function grantDirectReport(User $user, User $target): bool
    {
        if ($target->isOwner()) {
            return false;
        }

        if ($user->isOwner()) {
            return true;
        }

        return $user->isSupervisor()
            && (int) $target->id !== (int) $user->id
            && in_array((int) $target->id, $user->subtreeIds(), true);
    }

    public function offboard(User $user, User $target): bool
    {
        return $user->isOwner() && ! $target->isOwner() && ! $target->isOffboarded();
    }

    public function viewArchive(User $user, User $target): bool
    {
        if ($user->isOwner() || (int) $user->id === (int) $target->id) {
            return true;
        }

        return $user->isManager() && in_array((int) $target->id, $user->subtreeIds(), true);
    }
}
