<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DailyTaskTemplate extends Model
{
    public const RECURRENCES = ['daily', 'weekly', 'monthly'];

    public const PRIORITIES = ['low', 'medium', 'high'];

    public const ASSIGNEE_MODES = ['fixed', 'rotation'];

    protected $fillable = [
        'title',
        'description',
        'department_id',
        'priority',
        'is_active',
        'recurrence',
        'weekdays',
        'day_of_month',
        'assignee_mode',
        'start_date',
        'end_date',
        'created_by_id',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'weekdays' => 'array',
            'day_of_month' => 'integer',
            'start_date' => 'date',
            'end_date' => 'date',
        ];
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_id');
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'daily_task_template_user')
            ->withPivot('sort_order')
            ->orderBy('daily_task_template_user.sort_order')
            ->orderBy('users.name');
    }

    public function occurrences(): HasMany
    {
        return $this->hasMany(DailyTaskOccurrence::class);
    }
}
