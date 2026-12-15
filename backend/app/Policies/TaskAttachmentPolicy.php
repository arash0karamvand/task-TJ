<?php

namespace App\Policies;

use App\Models\Task;
use App\Models\TaskAttachment;
use App\Models\User;

class TaskAttachmentPolicy
{
    public function create(User $user, Task $task): bool
    {
        return $user->can('view', $task);
    }

    public function view(User $user, TaskAttachment $attachment): bool
    {
        return $user->can('view', $attachment->task);
    }

    public function delete(User $user, TaskAttachment $attachment): bool
    {
        return $user->isOwner() || $attachment->user_id === $user->id;
    }
}
