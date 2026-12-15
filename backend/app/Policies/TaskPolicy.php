<?php

namespace App\Policies;

use App\Models\Task;
use App\Models\User;

class TaskPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Task $task): bool
    {
        if ($user->isOwner()) {
            return true;
        }

        return Task::query()->visibleTo($user)->whereKey($task->id)->exists();
    }

    public function create(User $user): bool
    {
        return true;
    }

    /**
     * ارجاع تسک: مالک به همه؛ مدیر فقط به شاخهٔ خودش؛ کارمند فقط به خودش.
     */
    public function assignTo(User $user, User $assignee): bool
    {
        if ($user->isOwner()) {
            return true;
        }

        if ($user->isSupervisor()) {
            if ($assignee->role === User::ROLE_OWNER) {
                return false;
            }

            return in_array((int) $assignee->id, $user->subtreeIds(), true)
                || ($user->department_id !== null && $assignee->department_id === $user->department_id);
        }

        return (int) $assignee->id === (int) $user->id;
    }

    public function update(User $user, Task $task): bool
    {
        if ($user->isOwner() || (int) $task->creator_id === (int) $user->id) {
            return true;
        }

        return $user->isSupervisor()
            && Task::query()->visibleTo($user)->whereKey($task->id)->exists();
    }

    public function updateStatus(User $user, Task $task): bool
    {
        if ($user->isOwner()
            || (int) $task->assignee_id === (int) $user->id
            || (int) $task->creator_id === (int) $user->id
            || $task->shares()->where('user_id', $user->id)->exists()) {
            return true;
        }

        return $user->isSupervisor()
            && Task::query()->visibleTo($user)->whereKey($task->id)->exists();
    }

    public function delete(User $user, Task $task): bool
    {
        return $user->isOwner() || (int) $task->creator_id === (int) $user->id;
    }

    public function setVisibility(User $user, Task $task): bool
    {
        return $user->isManager();
    }

    public function groupByAssignee(User $user): bool
    {
        return $user->isManager();
    }

    public function delegate(User $user, Task $task): bool
    {
        if ($user->isOwner()
            || (int) $task->creator_id === (int) $user->id
            || (int) $task->assignee_id === (int) $user->id) {
            return true;
        }

        return $user->isSupervisor()
            && Task::query()->visibleTo($user)->whereKey($task->id)->exists();
    }

    public function delegateTo(User $actor, User $target): bool
    {
        if (! $target->is_active || (int) $target->id === (int) $actor->id) {
            return false;
        }

        if ($actor->isOwner()) {
            return true;
        }

        if ($target->isOwner()) {
            return false;
        }

        if ($actor->isSupervisor()) {
            return in_array((int) $target->id, $actor->subtreeIds(), true)
                || ($actor->department_id !== null && $target->department_id === $actor->department_id);
        }

        return true;
    }

    public function share(User $user, Task $task): bool
    {
        if ($user->isOwner()
            || (int) $task->creator_id === (int) $user->id
            || (int) $task->assignee_id === (int) $user->id) {
            return true;
        }

        return $user->isSupervisor()
            && Task::query()->visibleTo($user)->whereKey($task->id)->exists();
    }

    public function viewTrash(User $user): bool
    {
        return $user->isOwner();
    }

    public function restore(User $user, Task $task): bool
    {
        return $user->isOwner();
    }

    public function forceDelete(User $user, Task $task): bool
    {
        return $user->isOwner();
    }
}
