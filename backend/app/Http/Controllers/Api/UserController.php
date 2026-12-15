<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\User\StoreUserRequest;
use App\Http\Requests\User\UpdateUserRequest;
use App\Http\Resources\ReportResource;
use App\Http\Resources\ReportSummaryResource;
use App\Http\Resources\TaskResource;
use App\Http\Resources\UserResource;
use App\Models\DirectReportGrant;
use App\Models\Report;
use App\Models\ReportSummary;
use App\Models\Role;
use App\Models\Task;
use App\Models\TaskHistory;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class UserController extends Controller
{
    private const TASK_RELATIONS = [
        'assignee:id,name,role,job_title,department_id',
        'assignee.department:id,name,slug',
        'creator:id,name,role',
        'department:id,name,slug',
        'delegatedBy:id,name,role',
        'delegatedTo:id,name,role',
        'shares.user:id,name,role,job_title,department_id',
    ];

    private const REPORT_RELATIONS = [
        'author.department:id,name,slug',
        'task:id,title,deleted_at',
        'manager:id,name,role',
        'department:id,name,slug',
        'summary:id,title',
        'recipients.user:id,name,role',
    ];

    private const SUMMARY_RELATIONS = [
        'manager:id,name,role',
        'reports.author.department:id,name,slug',
        'reports.task:id,title,deleted_at',
        'reports.manager:id,name,role',
        'reports.recipients.user:id,name,role',
    ];

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', User::class);

        $viewer = $request->user();

        $query = User::query()
            ->with(['department', 'manager:id,name,role', 'roles'])
            ->withCount([
                'assignedTasks as open_tasks_count' => fn ($query) => $query->whereIn('status', Task::OPEN_STATUSES),
                'assignedTasks as done_tasks_count' => fn ($query) => $query->where('status', Task::STATUS_DONE),
                'assignedTasks as overdue_tasks_count' => fn ($query) => $query
                    ->whereIn('status', Task::OPEN_STATUSES)
                    ->whereNotNull('due_date')
                    ->whereDate('due_date', '<', today()),
            ])
            ->orderByRaw("CASE role WHEN 'owner' THEN 0 WHEN 'supervisor' THEN 1 ELSE 2 END")
            ->orderBy('name');

        if ($viewer->isOwner()) {
            $query->whereNull('left_at')->where(function ($query) use ($viewer) {
                $query->where('role', '!=', User::ROLE_OWNER)->orWhere('id', $viewer->id);
            });
        } elseif ($viewer->isSupervisor()) {
            $query->whereIn('id', $viewer->subtreeIds())
                ->whereNull('left_at')
                ->where('is_active', true)
                ->whereIn('role', [User::ROLE_SUPERVISOR, User::ROLE_EMPLOYEE]);
        } elseif ($viewer->isEmployee()) {
            if ($viewer->isCrm()) {
                $salesIds = User::query()
                    ->whereHas('department', fn ($q) => $q->whereIn('slug', ['sales', 'online-sales']))
                    ->where('is_active', true)
                    ->pluck('id')
                    ->push($viewer->id)
                    ->unique()
                    ->values()
                    ->all();

                $query->whereIn('id', $salesIds)->where('is_active', true)->whereNull('left_at');
            } else {
                $query->where('id', $viewer->id);
            }
        } else {
            $query->whereRaw('1 = 0');
        }

        return UserResource::collection($query->get());
    }

    public function options(Request $request): AnonymousResourceCollection
    {
        $users = User::query()
            ->active()
            ->whereNull('left_at')
            ->with(['department:id,name,slug', 'manager:id,name,role', 'roles'])
            ->orderByRaw("CASE role WHEN 'owner' THEN 0 WHEN 'supervisor' THEN 1 ELSE 2 END")
            ->orderBy('name')
            ->get();

        return UserResource::collection($users);
    }

    public function offboarded(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', User::class);

        $viewer = $request->user();

        $query = User::query()
            ->whereNotNull('left_at')
            ->with(['department', 'manager:id,name,role', 'offboardedBy:id,name,role', 'roles'])
            ->withCount('authoredReports')
            ->orderByDesc('left_at');

        if (! $viewer->isOwner()) {
            $query->whereIn('id', $viewer->subtreeIds());
        }

        return UserResource::collection($query->get());
    }

    public function show(Request $request, User $user): JsonResponse
    {
        $this->authorize('view', $user);

        $user->load(['department', 'manager:id,name,role', 'offboardedBy:id,name,role', 'roles'])->loadCount([
            'assignedTasks as open_tasks_count' => fn ($query) => $query->whereIn('status', Task::OPEN_STATUSES),
            'assignedTasks as done_tasks_count' => fn ($query) => $query->where('status', Task::STATUS_DONE),
            'assignedTasks as overdue_tasks_count' => fn ($query) => $query
                ->whereIn('status', Task::OPEN_STATUSES)
                ->whereNotNull('due_date')
                ->whereDate('due_date', '<', today()),
        ]);

        $tasks = Task::query()
            ->where('assignee_id', $user->id)
            ->whereIn('status', Task::OPEN_STATUSES)
            ->visibleTo($request->user())
            ->with(self::TASK_RELATIONS)
            ->withCount('comments')
            ->orderByRaw("CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END")
            ->orderByRaw('due_date IS NULL')
            ->orderBy('due_date')
            ->get();

        $logs = $user->directReportGrants()
            ->with('grantedBy:id,name,role')
            ->limit(20)
            ->get()
            ->map(fn (DirectReportGrant $grant) => [
                'id' => $grant->id,
                'action' => $grant->action,
                'note' => $grant->note,
                'created_at' => $grant->created_at?->toIso8601String(),
                'granted_by' => $grant->grantedBy ? [
                    'id' => $grant->grantedBy->id,
                    'name' => $grant->grantedBy->name,
                    'role' => $grant->grantedBy->role,
                ] : null,
            ]);

        return response()->json([
            'data' => [
                'user' => (new UserResource($user))->resolve($request),
                'tasks' => TaskResource::collection($tasks)->resolve($request),
                'direct_permission_logs' => $logs,
                'can_grant_direct_report' => $request->user()->can('grantDirectReport', $user),
                'can_manage_user' => $request->user()->can('update', $user),
                'can_offboard' => $request->user()->can('offboard', $user),
            ],
        ]);
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $data = $request->validated();
        $data['is_active'] = $data['is_active'] ?? true;

        $owner = User::query()->where('role', User::ROLE_OWNER)->first();
        $roleIds = $data['role_ids'] ?? null;
        $legacyRole = $data['role'] ?? null;
        unset($data['role_ids'], $data['role']);

        $direct = (bool) ($data['can_report_direct'] ?? false);
        $data['can_report_direct'] = $direct;

        if (array_key_exists('section_access', $data)) {
            $data['section_access'] = is_array($data['section_access'])
                ? array_values(array_unique(array_diff($data['section_access'], ['users'])))
                : null;
        }

        $user = DB::transaction(function () use ($data, $roleIds, $legacyRole, $direct, $owner, $request) {
            $user = User::create($data + ['role' => User::ROLE_EMPLOYEE]);

            if ($roleIds === null) {
                $slug = $legacyRole === User::ROLE_SUPERVISOR ? Role::MANAGER_SLUG : Role::EMPLOYEE_SLUG;
                $roleIds = Role::query()->where('slug', $slug)->pluck('id')->all();
            }

            $user->syncRoles($roleIds);
            $user->refresh();

            // Managers report directly to the owner; other staff keep the selected manager (default owner).
            $user->manager_id = $user->isManager() ? $owner?->id : ($data['manager_id'] ?? $owner?->id);
            $user->save();

            if ($direct) {
                DirectReportGrant::create([
                    'user_id' => $user->id,
                    'granted_by_id' => $request->user()->id,
                    'action' => 'granted',
                    'note' => 'فعال‌سازی هنگام ایجاد حساب کاربری',
                ]);
            }

            return $user;
        });

        return (new UserResource($user->fresh()->load(['department', 'manager:id,name,role', 'roles'])))
            ->response()
            ->setStatusCode(201);
    }

    public function update(UpdateUserRequest $request, User $user): UserResource
    {
        $data = $request->validated();

        if ($user->isOwner()) {
            unset($data['role'], $data['role_ids'], $data['is_active'], $data['manager_id'], $data['section_access'], $data['can_report_direct']);

            if (array_key_exists('password', $data) && blank($data['password'])) {
                unset($data['password']);
            }

            $user->fill($data)->save();
            $ownerRoleId = Role::query()->where('slug', Role::OWNER_SLUG)->value('id');
            if ($ownerRoleId) {
                $user->syncRoles([$ownerRoleId]);
            }

            return new UserResource($user->fresh()->load(['department', 'manager:id,name,role', 'roles']));
        }

        if (array_key_exists('password', $data) && blank($data['password'])) {
            unset($data['password']);
        }

        $owner = User::query()->where('role', User::ROLE_OWNER)->first();
        $roleIds = $data['role_ids'] ?? null;
        $legacyRole = $data['role'] ?? null;
        unset($data['role_ids'], $data['role']);

        if ($roleIds === null && $legacyRole !== null) {
            $slug = $legacyRole === User::ROLE_SUPERVISOR ? Role::MANAGER_SLUG : Role::EMPLOYEE_SLUG;
            $roleIds = Role::query()->where('slug', $slug)->pluck('id')->all();
        }

        if (array_key_exists('section_access', $data)) {
            $data['section_access'] = is_array($data['section_access'])
                ? array_values(array_unique(array_diff($data['section_access'], ['users'])))
                : null;
        }

        $directChanged = array_key_exists('can_report_direct', $data)
            && (bool) $data['can_report_direct'] !== (bool) $user->can_report_direct;
        $directValue = $directChanged ? (bool) $data['can_report_direct'] : null;

        DB::transaction(function () use ($user, $data, $roleIds, $owner, $directChanged, $directValue, $request) {
            $user->fill($data)->save();

            if ($roleIds !== null) {
                $user->syncRoles($roleIds);
            }

            $user->refresh();
            $user->load('roles');

            if ($user->isManager()) {
                $user->manager_id = $owner?->id;
            } elseif (array_key_exists('manager_id', $data) && $data['manager_id'] === null) {
                $user->manager_id = $owner?->id;
            }
            $user->save();

            if ($directChanged) {
                DirectReportGrant::create([
                    'user_id' => $user->id,
                    'granted_by_id' => $request->user()->id,
                    'action' => $directValue ? 'granted' : 'revoked',
                    'note' => 'تغییر از فرم مدیریت کاربران',
                ]);
            }
        });

        return new UserResource($user->fresh()->load(['department', 'manager:id,name,role', 'roles']));
    }

    public function toggleActive(Request $request, User $user): UserResource
    {
        $this->authorize('toggleActive', $user);

        $user->is_active = ! $user->is_active;

        if ($user->is_active && $user->left_at !== null) {
            // Re-hiring / returning an offboarded user
            $user->left_at = null;
            $user->offboarded_by_id = null;
            $user->offboard_note = null;
        }

        $user->save();

        return new UserResource($user->load(['department', 'manager:id,name,role', 'offboardedBy:id,name,role', 'roles']));
    }

    public function directReport(Request $request, User $user): JsonResponse
    {
        $this->authorize('grantDirectReport', $user);

        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $enabled = (bool) $data['enabled'];
        $changed = $enabled !== (bool) $user->can_report_direct;

        DB::transaction(function () use ($user, $enabled, $changed, $data, $request) {
            if ($changed) {
                $user->can_report_direct = $enabled;
                $user->save();

                DirectReportGrant::create([
                    'user_id' => $user->id,
                    'granted_by_id' => $request->user()->id,
                    'action' => $enabled ? 'granted' : 'revoked',
                    'note' => $data['note'] ?? null,
                ]);
            }
        });

        $logs = $user->directReportGrants()
            ->with('grantedBy:id,name,role')
            ->limit(20)
            ->get()
            ->map(fn (DirectReportGrant $grant) => [
                'id' => $grant->id,
                'action' => $grant->action,
                'note' => $grant->note,
                'created_at' => $grant->created_at?->toIso8601String(),
                'granted_by' => $grant->grantedBy ? [
                    'id' => $grant->grantedBy->id,
                    'name' => $grant->grantedBy->name,
                    'role' => $grant->grantedBy->role,
                ] : null,
            ]);

        return response()->json([
            'data' => [
                'user' => (new UserResource($user->fresh()->load(['department', 'manager:id,name,role', 'roles'])))->resolve($request),
                'direct_permission_logs' => $logs,
                'changed' => $changed,
            ],
        ]);
    }

    public function offboard(Request $request, User $user): JsonResponse
    {
        $this->authorize('offboard', $user);

        $data = $request->validate([
            'reassign_to_id' => ['nullable', 'integer', Rule::exists('users', 'id')->where(fn ($query) => $query->where('is_active', true)->whereNull('left_at'))],
            'note' => ['nullable', 'string', 'max:255'],
        ]);

        $openTasks = Task::query()
            ->where('assignee_id', $user->id)
            ->whereIn('status', Task::OPEN_STATUSES)
            ->get();

        $reassignTo = null;
        if ($openTasks->isNotEmpty()) {
            if (empty($data['reassign_to_id'])) {
                throw ValidationException::withMessages([
                    'reassign_to_id' => 'این کاربر ' . $openTasks->count() . ' تسک باز دارد؛ برای خروج او، جانشین انتقال تسک‌ها را انتخاب کنید.',
                ]);
            }

            $reassignTo = User::query()->where('is_active', true)->whereNull('left_at')->find($data['reassign_to_id']);

            if (! $reassignTo) {
                throw ValidationException::withMessages(['reassign_to_id' => 'کاربر جانشین یافت نشد یا فعال نیست.']);
            }

            if ((int) $reassignTo->id === (int) $user->id) {
                throw ValidationException::withMessages(['reassign_to_id' => 'جانشین نمی‌تواند خود کاربر باشد.']);
            }
        }

        $actor = $request->user();

        DB::transaction(function () use ($user, $openTasks, $reassignTo, $actor, $data) {
            foreach ($openTasks as $task) {
                TaskHistory::create([
                    'task_id' => $task->id,
                    'action' => TaskHistory::ACTION_REASSIGNED_ON_OFFBOARD,
                    'from_user_id' => $user->id,
                    'to_user_id' => $reassignTo->id,
                    'performed_by_id' => $actor->id,
                    'note' => $data['note'] ?? null,
                ]);

                $task->assignee_id = $reassignTo->id;
                $task->department_id = $reassignTo->department_id ?? $task->department_id;
                $task->save();
            }

            $user->is_active = false;
            $user->left_at = now();
            $user->offboarded_by_id = $actor->id;
            $user->offboard_note = $data['note'] ?? null;
            $user->save();
        });

        return response()->json([
            'data' => [
                'user' => (new UserResource($user->fresh()->load(['department', 'manager:id,name,role', 'offboardedBy:id,name,role', 'roles'])))->resolve($request),
                'reassigned_tasks' => $openTasks->count(),
                'reassign_to' => $reassignTo ? ['id' => $reassignTo->id, 'name' => $reassignTo->name] : null,
            ],
        ]);
    }

    public function archive(Request $request, User $user): JsonResponse
    {
        $this->authorize('viewArchive', $user);

        $user->load(['department', 'manager:id,name,role', 'offboardedBy:id,name,role', 'roles']);

        $openTasks = Task::query()
            ->where('assignee_id', $user->id)
            ->whereIn('status', Task::OPEN_STATUSES)
            ->with(self::TASK_RELATIONS)
            ->withCount('comments')
            ->orderByRaw("CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END")
            ->orderByRaw('due_date IS NULL')
            ->orderBy('due_date')
            ->get();

        $completedTasks = Task::query()
            ->where('assignee_id', $user->id)
            ->whereIn('status', [Task::STATUS_DONE, Task::STATUS_CANCELED])
            ->with(self::TASK_RELATIONS)
            ->withCount('comments')
            ->latest('updated_at')
            ->get();

        $reports = Report::query()
            ->where('author_id', $user->id)
            ->with(self::REPORT_RELATIONS)
            ->latest()
            ->get();

        $summaries = ReportSummary::query()
            ->where('manager_id', $user->id)
            ->with(self::SUMMARY_RELATIONS)
            ->withCount('reports')
            ->latest()
            ->get();

        $handovers = TaskHistory::query()
            ->where('from_user_id', $user->id)
            ->whereIn('action', [
                TaskHistory::ACTION_REASSIGNED,
                TaskHistory::ACTION_REASSIGNED_ON_OFFBOARD,
                TaskHistory::ACTION_DELEGATED_OUT,
            ])
            ->with(['task', 'toUser:id,name,role,job_title', 'performedBy:id,name,role'])
            ->latest('id')
            ->get()
            ->map(fn (TaskHistory $history) => [
                'id' => $history->id,
                'action' => $history->action,
                'action_label' => match ($history->action) {
                    TaskHistory::ACTION_REASSIGNED_ON_OFFBOARD => 'انتقال در زمان خروج از سازمان',
                    TaskHistory::ACTION_DELEGATED_OUT => 'واگذاری تسک',
                    default => 'تغییر مسئول تسک',
                },
                'task' => $history->task ? [
                    'id' => $history->task->id,
                    'title' => $history->task->title,
                    'status' => $history->task->status,
                    'status_label' => match ($history->task->status) {
                        Task::STATUS_IN_PROGRESS => 'در حال انجام',
                        Task::STATUS_DONE => 'انجام‌شده',
                        Task::STATUS_CANCELED => 'لغو‌شده',
                        default => 'در انتظار',
                    },
                    'trashed' => $history->task->trashed(),
                    'due_date' => $history->task->due_date?->format('Y-m-d'),
                ] : null,
                'to_user' => $history->toUser ? [
                    'id' => $history->toUser->id,
                    'name' => $history->toUser->name,
                    'job_title' => $history->toUser->job_title,
                ] : null,
                'performed_by' => $history->performedBy ? [
                    'id' => $history->performedBy->id,
                    'name' => $history->performedBy->name,
                ] : null,
                'note' => $history->note,
                'created_at' => $history->created_at?->toIso8601String(),
            ]);

        $tickets = Ticket::query()
            ->where('creator_id', $user->id)
            ->latest()
            ->get()
            ->map(fn (Ticket $ticket) => [
                'id' => $ticket->id,
                'subject' => $ticket->subject,
                'status' => $ticket->status,
                'status_label' => match ($ticket->status) {
                    Ticket::STATUS_ANSWERED => 'پاسخ داده شده',
                    Ticket::STATUS_CLOSED => 'بسته شده',
                    default => 'باز',
                },
                'created_at' => $ticket->created_at?->toIso8601String(),
            ]);

        return response()->json([
            'data' => [
                'user' => (new UserResource($user))->resolve($request),
                'open_tasks' => TaskResource::collection($openTasks)->resolve($request),
                'completed_tasks' => TaskResource::collection($completedTasks)->resolve($request),
                'reports' => ReportResource::collection($reports)->resolve($request),
                'summaries' => ReportSummaryResource::collection($summaries)->resolve($request),
                'handovers' => $handovers,
                'tickets' => $tickets,
                'counts' => [
                    'open_tasks' => $openTasks->count(),
                    'completed_tasks' => $completedTasks->count(),
                    'reports' => $reports->count(),
                    'summaries' => $summaries->count(),
                    'handovers' => $handovers->count(),
                    'tickets' => $tickets->count(),
                ],
            ],
        ]);
    }
}
