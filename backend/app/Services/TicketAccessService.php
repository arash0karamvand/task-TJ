<?php

namespace App\Services;

use App\Models\Department;
use App\Models\Ticket;
use App\Models\TicketDomain;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class TicketAccessService
{
    /**
     * Active ticket domains assigned directly to the user or to any of their roles.
     *
     * @return Collection<int, TicketDomain>
     */
    public function effectiveDomains(User $user): Collection
    {
        if ($user->isOwner()) {
            return TicketDomain::query()->where('is_active', true)->with('departments')->get();
        }

        $roleIds = $user->roles()->pluck('roles.id')->all();

        return TicketDomain::query()
            ->where('is_active', true)
            ->where(function ($query) use ($user, $roleIds) {
                $query->whereHas('users', fn ($q) => $q->where('users.id', $user->id));

                if (count($roleIds) > 0) {
                    $query->orWhereHas('roles', fn ($q) => $q->whereIn('roles.id', $roleIds));
                }
            })
            ->with('departments')
            ->get();
    }

    /**
     * Department IDs the user may target when creating a ticket.
     * The user's own department is always allowed.
     *
     * @return array<int, int>
     */
    public function allowedDepartmentIds(User $user): array
    {
        if ($user->isOwner()) {
            return Department::query()->pluck('id')->map(fn ($id) => (int) $id)->all();
        }

        $domains = $this->effectiveDomains($user);

        if ($domains->contains(fn (TicketDomain $domain) => (bool) $domain->allow_all)) {
            return Department::query()->pluck('id')->map(fn ($id) => (int) $id)->all();
        }

        $ids = $domains
            ->flatMap(fn (TicketDomain $domain) => $domain->departments->pluck('id'))
            ->map(fn ($id) => (int) $id)
            ->all();

        if ($user->department_id) {
            $ids[] = (int) $user->department_id;
        }

        return array_values(array_unique($ids));
    }

    public function canSendToAll(User $user): bool
    {
        if ($user->isOwner()) {
            return true;
        }

        return $this->effectiveDomains($user)->contains(fn (TicketDomain $domain) => (bool) $domain->allow_all);
    }

    /**
     * Active users who may be selected as direct recipients by this user.
     *
     * @return array<int, int>
     */
    public function allowedUserIds(User $user): array
    {
        if ($this->canSendToAll($user)) {
            return User::query()
                ->where('is_active', true)
                ->whereNull('left_at')
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->all();
        }

        $departmentIds = $this->allowedDepartmentIds($user);
        if (count($departmentIds) === 0) {
            return [];
        }

        return User::query()
            ->where('is_active', true)
            ->whereNull('left_at')
            ->whereIn('department_id', $departmentIds)
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    /**
     * Validate target recipients/departments/scope for creating a ticket.
     *
     * @param  array<int, mixed>  $recipientIds
     * @param  array<int, mixed>  $departmentIds
     */
    public function validateTargets(User $user, array $recipientIds, array $departmentIds, string $scope): void
    {
        if ($scope === Ticket::SCOPE_ALL) {
            if (! $this->canSendToAll($user)) {
                throw ValidationException::withMessages([
                    'scope' => 'شما مجاز به ارسال تیکت به همهٔ کاربران و دپارتمان‌ها نیستید.',
                ]);
            }

            return;
        }

        $allowedDepartments = $this->allowedDepartmentIds($user);
        $invalidDepartments = array_values(array_filter(
            $departmentIds,
            fn ($id) => ! in_array((int) $id, $allowedDepartments, true)
        ));

        if (count($invalidDepartments) > 0) {
            throw ValidationException::withMessages([
                'department_ids' => 'برخی از دپارتمان‌های انتخاب‌شده در دامنهٔ مجاز شما برای ارسال تیکت نیستند.',
            ]);
        }

        $allowedUsers = $this->allowedUserIds($user);
        $filteredRecipients = array_values(array_filter(
            $recipientIds,
            fn ($id) => (int) $id !== (int) $user->id
        ));
        $invalidUsers = array_values(array_filter(
            $filteredRecipients,
            fn ($id) => ! in_array((int) $id, $allowedUsers, true)
        ));

        if (count($invalidUsers) > 0) {
            throw ValidationException::withMessages([
                'recipient_ids' => 'برخی از کاربران انتخاب‌شده در دامنهٔ مجاز شما برای ارسال تیکت نیستند.',
            ]);
        }
    }

    /**
     * Targets metadata exposed to the ticket creation form.
     */
    public function targetsFor(User $user): array
    {
        $departmentIds = $this->allowedDepartmentIds($user);
        $canAll = $this->canSendToAll($user);

        $departments = Department::query()
            ->whereIn('id', $departmentIds)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get()
            ->map(fn (Department $department) => [
                'id' => $department->id,
                'name' => $department->name,
                'slug' => $department->slug,
                'is_high_priority' => (bool) $department->is_high_priority,
                'is_own' => (int) $department->id === (int) $user->department_id,
            ])
            ->values();

        $users = User::query()
            ->where('is_active', true)
            ->whereNull('left_at')
            ->whereIn('id', $this->allowedUserIds($user))
            ->where('id', '!=', $user->id)
            ->with('department:id,name,slug')
            ->orderBy('name')
            ->get()
            ->map(fn (User $candidate) => [
                'id' => $candidate->id,
                'name' => $candidate->name,
                'job_title' => $candidate->job_title,
                'role' => $candidate->role,
                'role_label' => $candidate->isOwner() ? 'مدیرعامل' : ($candidate->isManager() ? 'مدیر' : 'کارمند'),
                'department_id' => $candidate->department_id,
                'department' => $candidate->department ? [
                    'id' => $candidate->department->id,
                    'name' => $candidate->department->name,
                    'slug' => $candidate->department->slug,
                ] : null,
            ])
            ->values();

        return [
            'can_send_all' => $canAll,
            'departments' => $departments,
            'users' => $users,
            'categories' => collect(Ticket::CATEGORIES)->map(fn ($value) => [
                'value' => $value,
                'label' => Ticket::categoryLabel($value),
            ])->values(),
            'priorities' => collect(Ticket::PRIORITIES)->map(fn ($value) => [
                'value' => $value,
                'label' => Ticket::priorityLabel($value),
            ])->values(),
            'statuses' => collect(Ticket::STATUSES)->map(fn ($value) => [
                'value' => $value,
                'label' => Ticket::statusLabel($value),
            ])->values(),
        ];
    }
}
