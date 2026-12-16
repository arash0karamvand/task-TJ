<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class TicketDomain extends Model
{
    protected $fillable = [
        'name',
        'slug',
        'description',
        'allow_all',
        'is_active',
        'sort_order',
    ];

    protected function casts(): array
    {
        return [
            'allow_all' => 'boolean',
            'is_active' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function departments(): BelongsToMany
    {
        return $this->belongsToMany(Department::class, 'ticket_domain_departments');
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'ticket_domain_roles');
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'ticket_domain_users');
    }
}
