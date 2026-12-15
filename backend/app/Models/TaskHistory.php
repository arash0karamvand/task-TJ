<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TaskHistory extends Model
{
    public const ACTION_REASSIGNED = 'reassigned';

    public const ACTION_REASSIGNED_ON_OFFBOARD = 'reassigned_on_offboard';

    public const ACTION_DELEGATED_OUT = 'delegated_out';

    protected $fillable = [
        'task_id',
        'action',
        'from_user_id',
        'to_user_id',
        'performed_by_id',
        'note',
    ];

    public function task(): BelongsTo
    {
        return $this->belongsTo(Task::class)->withTrashed();
    }

    public function fromUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'from_user_id');
    }

    public function toUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'to_user_id');
    }

    public function performedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'performed_by_id');
    }
}
