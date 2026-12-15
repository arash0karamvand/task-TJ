<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Storage;

class Task extends Model
{
    use HasFactory, SoftDeletes;

    public const PRIORITY_URGENT = 'urgent';

    public const PRIORITY_HIGH = 'high';

    public const PRIORITY_MEDIUM = 'medium';

    public const PRIORITY_LOW = 'low';

    public const PRIORITIES = [
        self::PRIORITY_URGENT,
        self::PRIORITY_HIGH,
        self::PRIORITY_MEDIUM,
        self::PRIORITY_LOW,
    ];

    public const STATUS_TODO = 'todo';

    public const STATUS_IN_PROGRESS = 'in_progress';

    public const STATUS_DONE = 'done';

    public const STATUS_CANCELED = 'canceled';

    public const STATUSES = [
        self::STATUS_TODO,
        self::STATUS_IN_PROGRESS,
        self::STATUS_DONE,
        self::STATUS_CANCELED,
    ];

    public const OPEN_STATUSES = [self::STATUS_TODO, self::STATUS_IN_PROGRESS];

    public const VISIBILITY_DEPARTMENT = 'department';

    public const VISIBILITY_PRIVATE = 'private';

    public const VISIBILITIES = [self::VISIBILITY_DEPARTMENT, self::VISIBILITY_PRIVATE];

    /** Departments whose non-private tasks are visible to the CRM expert. */
    public const CRM_VISIBLE_DEPARTMENTS = ['sales', 'online-sales'];

    protected $fillable = [
        'title',
        'description',
        'priority',
        'status',
        'assignee_id',
        'creator_id',
        'department_id',
        'due_date',
        'due_time',
        'visibility',
        'completed_at',
        'delegated_at',
        'delegated_by_id',
        'delegated_to_id',
        'delegated_from_task_id',
    ];

    protected function casts(): array
    {
        return [
            'due_date' => 'date',
            'completed_at' => 'datetime',
            'delegated_at' => 'datetime',
        ];
    }

    protected static function booted(): void
    {
        // Only remove attachment files on permanent delete; soft deletes keep them for restore.
        static::forceDeleting(function (Task $task) {
            foreach ($task->attachments()->get() as $attachment) {
                Storage::disk('local')->delete($attachment->path);
            }
        });
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creator_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function delegatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'delegated_by_id');
    }

    public function delegatedTo(): BelongsTo
    {
        return $this->belongsTo(User::class, 'delegated_to_id');
    }

    public function delegatedFrom(): BelongsTo
    {
        return $this->belongsTo(self::class, 'delegated_from_task_id')->withTrashed();
    }

    public function shares(): HasMany
    {
        return $this->hasMany(TaskShare::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(TaskComment::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(TaskAttachment::class);
    }

    public function isDelegated(): bool
    {
        return $this->delegated_at !== null;
    }

    /**
     * Tasks a user is allowed to see:
     * - owner: everything
     * - supervisor: own branch (subtree + department non-private + shared)
     * - employee: own tasks, department non-private, tasks shared with them
     * - CRM expert: additionally non-private tasks of both sales channels
     */
    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        if ($user->isOwner()) {
            return $query;
        }

        if ($user->isSupervisor()) {
            $ids = $user->subtreeIds();

            return $query->where(function (Builder $query) use ($user, $ids) {
                $query->whereIn('assignee_id', $ids)
                    ->orWhereIn('creator_id', $ids)
                    ->orWhereHas('shares', fn (Builder $q) => $q->where('user_id', $user->id));

                if ($user->department_id) {
                    $query->orWhere(function (Builder $query) use ($user) {
                        $query->where('department_id', $user->department_id)
                            ->where('visibility', self::VISIBILITY_DEPARTMENT);
                    });
                }
            });
        }

        return $query->where(function (Builder $query) use ($user) {
            $query->where('assignee_id', $user->id)
                ->orWhere('creator_id', $user->id)
                ->orWhereHas('shares', fn (Builder $q) => $q->where('user_id', $user->id));

            if ($user->department_id) {
                $query->orWhere(function (Builder $query) use ($user) {
                    $query->where('department_id', $user->department_id)
                        ->where('visibility', self::VISIBILITY_DEPARTMENT);
                });
            }

            if ($user->isCrm()) {
                $crmDepartments = Department::query()
                    ->whereIn('slug', self::CRM_VISIBLE_DEPARTMENTS)
                    ->pluck('id');

                if ($crmDepartments->isNotEmpty()) {
                    $query->orWhere(function (Builder $query) use ($crmDepartments) {
                        $query->whereIn('department_id', $crmDepartments)
                            ->where('visibility', self::VISIBILITY_DEPARTMENT);
                    });
                }
            }
        });
    }

    public function isOverdue(): bool
    {
        return $this->due_date !== null
            && in_array($this->status, self::OPEN_STATUSES, true)
            && $this->due_date->lt(today());
    }

    public static function priorityRank(string $priority): int
    {
        return array_search($priority, self::PRIORITIES, true) ?: 0;
    }
}
