<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Report extends Model
{
    public const ROUTE_MANAGER = 'manager';

    public const ROUTE_MANAGER_AND_CEO = 'manager_and_ceo';

    public const ROUTE_CEO_ONLY = 'ceo_only';

    public const ROUTES = [self::ROUTE_MANAGER, self::ROUTE_MANAGER_AND_CEO, self::ROUTE_CEO_ONLY];

    public const BASIS_TASK_FROM_OWNER = 'task_from_owner';

    public const BASIS_DIRECT_PERMISSION = 'direct_permission';

    public const BASIS_STAFF = 'staff_report';

    protected $fillable = [
        'author_id',
        'task_id',
        'summary_id',
        'title',
        'body',
        'route',
        'basis',
        'manager_id',
        'department_id',
    ];

    public function author(): BelongsTo
    {
        return $this->belongsTo(User::class, 'author_id');
    }

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class)->withTrashed();
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function summary(): BelongsTo
    {
        return $this->belongsTo(ReportSummary::class, 'summary_id');
    }

    public function recipients(): HasMany
    {
        return $this->hasMany(ReportRecipient::class);
    }
}
