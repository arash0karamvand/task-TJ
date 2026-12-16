<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Ticket extends Model
{
    public const CATEGORIES = ['financial', 'sales', 'warehouse', 'technical', 'administrative', 'other'];

    public const PRIORITIES = ['low', 'medium', 'high', 'urgent'];

    public const SCOPE_SELECTED = 'selected';

    public const SCOPE_ALL = 'all';

    public const SCOPES = [self::SCOPE_SELECTED, self::SCOPE_ALL];

    public const STATUS_OPEN = 'open';

    public const STATUS_IN_PROGRESS = 'in_progress';

    public const STATUS_ANSWERED = 'answered';

    public const STATUS_CLOSED = 'closed';

    public const STATUSES = [self::STATUS_OPEN, self::STATUS_IN_PROGRESS, self::STATUS_ANSWERED, self::STATUS_CLOSED];

    protected $fillable = [
        'code',
        'creator_id',
        'subject',
        'body',
        'category',
        'priority',
        'scope',
        'due_date',
        'status',
        'closed_at',
    ];

    protected function casts(): array
    {
        return [
            'closed_at' => 'datetime',
            'due_date' => 'date',
        ];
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

    public function attachments(): HasMany
    {
        return $this->hasMany(TicketAttachment::class)->orderBy('created_at');
    }

    public function transfers(): HasMany
    {
        return $this->hasMany(TicketTransfer::class)->orderBy('created_at');
    }

    public function events(): HasMany
    {
        return $this->hasMany(TicketEvent::class)->orderBy('created_at')->orderBy('id');
    }

    public static function categoryLabel(string $category): string
    {
        return match ($category) {
            'financial' => 'مالی',
            'sales' => 'فروش',
            'warehouse' => 'انبار',
            'technical' => 'فنی',
            'administrative' => 'اداری',
            default => 'سایر',
        };
    }

    public static function priorityLabel(string $priority): string
    {
        return match ($priority) {
            'urgent' => 'فوری',
            'high' => 'بالا',
            'low' => 'پایین',
            default => 'متوسط',
        };
    }

    public static function statusLabel(string $status): string
    {
        return match ($status) {
            self::STATUS_IN_PROGRESS => 'در حال بررسی',
            self::STATUS_ANSWERED => 'پاسخ داده شده',
            self::STATUS_CLOSED => 'بسته شده',
            default => 'باز',
        };
    }
}
