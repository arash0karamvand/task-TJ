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
     * ارجاع تسک بر اساس سلسله‌مراتب سازمانی:
     * - هر کاربر می‌تواند به خودش تسک بدهد.
     * - مدیرعامل به همه.
     * - مدیر فقط به زیرمجموعهٔ خودش که سطح پایین‌تری دارند (نه بالادست و نه هم‌رده).
     * - کارمند فقط به خودش.
     */
    public function assignTo(User $user, User $assignee): bool
    {
        if (! $assignee->is_active || $assignee->isOffboarded()) {
            return false;
        }

        if ((int) $user->id === (int) $assignee->id) {
            return true;
        }

        if ($user->isOwner()) {
            return true;
        }

        if ($user->isManager()) {
            if ($assignee->isOwner()) {
                return false;
            }

            if ($assignee->hierarchyLevel() >= $user->hierarchyLevel()) {
                return false;
            }

            return in_array((int) $assignee->id, $user->subtreeIds(), true);
        }

        return false;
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
        if ((int) $target->id === (int) $actor->id) {
            return false;
        }

        return $this->assignTo($actor, $target);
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
