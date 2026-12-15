<?php

namespace App\Services;

use App\Models\Task;
use App\Models\TaskHistory;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class TaskService
{
    public function create(User $creator, array $data): Task
    {
        $assignee = User::findOrFail($data['assignee_id']);

        return Task::create([
            'title' => trim($data['title']),
            'description' => $data['description'] ?? null,
            'priority' => $data['priority'],
            'status' => Task::STATUS_TODO,
            'assignee_id' => $assignee->id,
            'creator_id' => $creator->id,
            'department_id' => $assignee->department_id ?? $creator->department_id,
            'due_date' => $data['due_date'] ?? null,
            'due_time' => $data['due_time'] ?? null,
            'visibility' => $creator->isManager()
                ? ($data['visibility'] ?? Task::VISIBILITY_DEPARTMENT)
                : Task::VISIBILITY_DEPARTMENT,
            'completed_at' => null,
        ]);
    }

    public function update(Task $task, array $data, User $editor): Task
    {
        $previousAssigneeId = $task->assignee_id;

        if (isset($data['assignee_id']) && (int) $data['assignee_id'] !== $task->assignee_id) {
            $assignee = User::findOrFail($data['assignee_id']);
            $task->assignee_id = $assignee->id;
            $task->department_id = $assignee->department_id ?? $editor->department_id;
        }

        $fields = ['title', 'description', 'priority', 'due_date', 'due_time'];

        if ($editor->isManager()) {
            $fields[] = 'visibility';
        }

        foreach ($fields as $field) {
            if (array_key_exists($field, $data)) {
                $task->{$field} = $field === 'title' ? trim((string) $data[$field]) : $data[$field];
            }
        }

        $task->save();

        if ((int) $previousAssigneeId !== (int) $task->assignee_id) {
            TaskHistory::create([
                'task_id' => $task->id,
                'action' => TaskHistory::ACTION_REASSIGNED,
                'from_user_id' => $previousAssigneeId,
                'to_user_id' => $task->assignee_id,
                'performed_by_id' => $editor->id,
            ]);
        }

        return $task;
    }

    public function updateStatus(Task $task, string $status): Task
    {
        $wasDone = $task->status === Task::STATUS_DONE;
        $task->status = $status;

        if ($status === Task::STATUS_DONE) {
            $task->completed_at = now();
        } elseif ($wasDone) {
            $task->completed_at = null;
        }

        $task->save();

        return $task;
    }

    /**
     * واگذاری تسک: نسخهٔ اصلی با لیبل «واگذارشده» سافت‌دیلیت می‌شود و
     * یک تسک فعال تازه برای گیرنده ساخته می‌شود.
     */
    public function delegate(Task $task, User $actor, User $target): Task
    {
        return DB::transaction(function () use ($task, $actor, $target) {
            $newTask = Task::create([
                'title' => $task->title,
                'description' => $task->description,
                'priority' => $task->priority,
                'status' => Task::STATUS_TODO,
                'assignee_id' => $target->id,
                'creator_id' => $task->creator_id,
                'department_id' => $target->department_id ?? $task->department_id,
                'due_date' => $task->due_date?->format('Y-m-d'),
                'due_time' => $task->due_time ? substr((string) $task->due_time, 0, 5) : null,
                'visibility' => $task->visibility,
                'completed_at' => null,
                'delegated_from_task_id' => $task->id,
            ]);

            foreach ($task->shares()->get() as $share) {
                if ((int) $share->user_id !== (int) $target->id && (int) $share->user_id !== (int) $task->assignee_id) {
                    $newTask->shares()->create([
                        'user_id' => $share->user_id,
                        'shared_by_id' => $share->shared_by_id,
                    ]);
                }
            }

            TaskHistory::create([
                'task_id' => $task->id,
                'action' => TaskHistory::ACTION_DELEGATED_OUT,
                'from_user_id' => $task->assignee_id,
                'to_user_id' => $target->id,
                'performed_by_id' => $actor->id,
            ]);

            $task->forceFill([
                'delegated_at' => now(),
                'delegated_by_id' => $actor->id,
                'delegated_to_id' => $target->id,
            ])->save();

            $task->delete();

            return $newTask;
        });
    }
}
