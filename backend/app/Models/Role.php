<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class Role extends Model
{
    use HasFactory;

    public const OWNER_SLUG = 'owner';

    public const MANAGER_SLUG = 'manager';

    public const EMPLOYEE_SLUG = 'employee';

    public const ACCOUNTANT_SLUG = 'accountant';

    protected $fillable = [
        'name',
        'slug',
        'description',
        'is_manager',
        'can_create_tickets',
        'permissions',
        'is_system',
    ];

    protected function casts(): array
    {
        return [
            'is_manager' => 'boolean',
            'can_create_tickets' => 'boolean',
            'permissions' => 'array',
            'is_system' => 'boolean',
        ];
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class)->withTimestamps();
    }

    public function isOwnerRole(): bool
    {
        return $this->slug === self::OWNER_SLUG;
    }
}
