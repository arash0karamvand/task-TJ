<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    public const ROLE_OWNER = 'owner';

    public const ROLE_SUPERVISOR = 'supervisor';

    public const ROLE_EMPLOYEE = 'employee';

    public const ROLES = [self::ROLE_OWNER, self::ROLE_SUPERVISOR, self::ROLE_EMPLOYEE];

    /** Sections a user can be granted access to (profile is always available). */
    public const SECTIONS = ['dashboard', 'tasks', 'calendar', 'daily_tasks', 'people', 'org', 'reports', 'tickets', 'users'];

    protected $fillable = [
        'name',
        'email',
        'password',
        'role',
        'department_id',
        'manager_id',
        'job_title',
        'phone',
        'is_active',
        'section_access',
        'can_report_direct',
        'left_at',
        'offboarded_by_id',
        'offboard_note',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'section_access' => 'array',
            'can_report_direct' => 'boolean',
            'left_at' => 'datetime',
        ];
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(self::class, 'manager_id');
    }

    public function offboardedBy(): BelongsTo
    {
        return $this->belongsTo(self::class, 'offboarded_by_id');
    }

    public function subordinates(): HasMany
    {
        return $this->hasMany(self::class, 'manager_id');
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class)->withTimestamps();
    }

    public function directReportGrants(): HasMany
    {
        return $this->hasMany(DirectReportGrant::class)->latest('id');
    }

    public function ticketDomains(): BelongsToMany
    {
        return $this->belongsToMany(TicketDomain::class, 'ticket_domain_users');
    }

    public function assignedTasks(): HasMany
    {
        return $this->hasMany(Task::class, 'assignee_id');
    }

    public function createdTasks(): HasMany
    {
        return $this->hasMany(Task::class, 'creator_id');
    }

    public function comments(): HasMany
    {
        return $this->hasMany(TaskComment::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(TaskAttachment::class);
    }

    public function authoredReports(): HasMany
    {
        return $this->hasMany(Report::class, 'author_id');
    }

    public function reportSummaries(): HasMany
    {
        return $this->hasMany(ReportSummary::class, 'manager_id');
    }

    public function isOwner(): bool
    {
        return $this->role === self::ROLE_OWNER;
    }

    /**
     * Organizational hierarchy rank used for task assignment rules.
     */
    public function hierarchyLevel(): int
    {
        if ($this->isOwner()) {
            return 100;
        }

        return $this->isManager() ? 50 : 10;
    }

    public function isSupervisor(): bool
    {
        return $this->role === self::ROLE_SUPERVISOR;
    }

    public function isEmployee(): bool
    {
        return $this->role === self::ROLE_EMPLOYEE;
    }

    /**
     * A user is a manager when at least one of their assigned roles is a manager role
     * (or they are the owner). The legacy `role` column is kept in sync for queries.
     */
    public function isManager(): bool
    {
        if ($this->isOwner() || $this->isSupervisor()) {
            return true;
        }

        if ($this->relationLoaded('roles')) {
            return $this->roles->contains(fn (Role $role) => (bool) $role->is_manager);
        }

        return $this->roles()->where('is_manager', true)->exists();
    }

    public function canCreateTickets(): bool
    {
        if ($this->relationLoaded('roles')) {
            return $this->roles->contains(fn (Role $role) => (bool) $role->can_create_tickets);
        }

        return $this->roles()->where('can_create_tickets', true)->exists();
    }

    public function hasRole(string $slug): bool
    {
        if ($this->relationLoaded('roles')) {
            return $this->roles->contains('slug', $slug);
        }

        return $this->roles()->where('slug', $slug)->exists();
    }

    public function canManageUsers(): bool
    {
        return $this->isOwner();
    }

    public function isOffboarded(): bool
    {
        return $this->left_at !== null;
    }

    public function isCrm(): bool
    {
        $slug = $this->relationLoaded('department') ? $this->department?->slug : $this->department()->value('slug');

        return $slug === 'crm';
    }

    /**
     * Default sections used only as a fallback when a user has no roles assigned
     * and no explicit per-user override.
     */
    public function defaultSections(): array
    {
        if ($this->isOwner()) {
            return self::SECTIONS;
        }

        if ($this->isSupervisor()) {
            return ['dashboard', 'tasks', 'calendar', 'daily_tasks', 'people', 'org', 'reports', 'tickets'];
        }

        return ['dashboard', 'tasks', 'calendar', 'daily_tasks', 'org', 'reports', 'tickets'];
    }

    /**
     * Effective sections:
     * 1) Owner: everything.
     * 2) Explicit per-user override (section_access array) wins.
     * 3) Otherwise union of all assigned role permissions.
     * `users` is exclusive to owner; `people` requires a manager-level role.
     */
    public function sections(): array
    {
        if ($this->isOwner()) {
            return self::SECTIONS;
        }

        $manager = $this->isManager();
        $allowed = array_values(array_diff(self::SECTIONS, ['users']));

        if (! $manager) {
            $allowed = array_values(array_diff($allowed, ['people']));
        }

        if (is_array($this->section_access)) {
            return array_values(array_intersect($allowed, $this->section_access));
        }

        $roles = $this->relationLoaded('roles') ? $this->roles : $this->roles()->get();

        if ($roles->isNotEmpty()) {
            $fromRoles = $roles->flatMap(fn (Role $role) => $role->permissions ?? [])->unique()->values()->all();

            return array_values(array_intersect($allowed, $fromRoles));
        }

        return array_values(array_intersect($allowed, $this->defaultSections()));
    }

    public function canSeeSection(string $section): bool
    {
        if ($section === 'profile') {
            return true;
        }

        return in_array($section, $this->sections(), true);
    }

    /**
     * Sync roles from IDs, keeping the legacy `role` column aligned.
     * The owner role can only belong to the fixed owner account.
     */
    public function syncRoles(array $roleIds): void
    {
        $roleIds = array_values(array_unique(array_map('intval', $roleIds)));
        $ownerRoleId = Role::query()->where('slug', Role::OWNER_SLUG)->value('id');

        if ($this->isOwner()) {
            $roleIds = $ownerRoleId ? [$ownerRoleId] : [];
        } elseif ($ownerRoleId) {
            $roleIds = array_values(array_diff($roleIds, [$ownerRoleId]));
        }

        if (count($roleIds) === 0 && ! $this->isOwner()) {
            $fallback = Role::query()->where('slug', Role::EMPLOYEE_SLUG)->value('id');
            if ($fallback) {
                $roleIds = [$fallback];
            }
        }

        $this->roles()->sync($roleIds);
        $this->unsetRelation('roles');

        $roles = $this->roles()->get();
        $this->role = $roles->contains('slug', Role::OWNER_SLUG)
            ? self::ROLE_OWNER
            : ($roles->contains(fn (Role $role) => (bool) $role->is_manager) ? self::ROLE_SUPERVISOR : self::ROLE_EMPLOYEE);
        $this->saveQuietly();
    }

    /**
     * Direct manager; if none is assigned (or the assigned manager is inactive/offboarded
     * or no longer holds a manager role), responsibility rolls up one level to the owner (CEO).
     */
    public function effectiveManager(): ?self
    {
        $owner = static::query()->where('role', self::ROLE_OWNER)->first();

        if ($this->isOwner()) {
            return null;
        }

        $manager = $this->manager_id ? static::query()->find($this->manager_id) : null;
        $guard = 0;

        while ($manager && $guard < 12) {
            if ($manager->isOwner()) {
                return $manager;
            }

            if ($manager->is_active && $manager->left_at === null && $manager->isManager()) {
                return $manager;
            }

            $manager = $manager->manager_id ? static::query()->find($manager->manager_id) : null;
            $guard++;
        }

        return $owner;
    }

    /**
     * IDs of this user and everyone below them in the reporting tree.
     */
    public function subtreeIds(): array
    {
        $rows = static::query()->get(['id', 'manager_id']);
        $ids = [$this->id];

        do {
            $added = false;
            foreach ($rows as $row) {
                if ($row->manager_id !== null && in_array((int) $row->manager_id, $ids, true) && ! in_array((int) $row->id, $ids, true)) {
                    $ids[] = (int) $row->id;
                    $added = true;
                }
            }
        } while ($added);

        return $ids;
    }

    public function scopeActive($query)
    {
        return $query->where('is_active', true);
    }
}
