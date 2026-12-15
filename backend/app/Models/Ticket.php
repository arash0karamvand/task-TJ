<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Ticket extends Model
{
    public const CATEGORIES = ['financial', 'sales', 'other'];

    public const PRIORITIES = ['low', 'medium', 'high'];

    public const STATUS_OPEN = 'open';

    public const STATUS_ANSWERED = 'answered';

    public const STATUS_CLOSED = 'closed';

    public const STATUSES = [self::STATUS_OPEN, self::STATUS_ANSWERED, self::STATUS_CLOSED];

    protected $fillable = [
        'creator_id',
        'subject',
        'body',
        'category',
        'priority',
        'status',
        'closed_at',
    ];

    protected function casts(): array
    {
        return ['closed_at' => 'datetime'];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creator_id');
    }

    public function recipients(): HasMany
    {
        return $this->hasMany(TicketRecipient::class);
    }

    public function replies(): HasMany
    {
        return $this->hasMany(TicketReply::class)->orderBy('created_at');
    }

    public function departmentRecipients(): HasMany
    {
        return $this->hasMany(TicketDepartment::class);
    }

    public function taskTags(): HasMany
    {
        return $this->hasMany(TicketTask::class);
    }
}
