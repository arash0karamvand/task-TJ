<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Task\StoreTaskRequest;
use App\Http\Requests\Task\UpdateTaskRequest;
use App\Http\Requests\Task\UpdateTaskStatusRequest;
use App\Http\Resources\TaskResource;
use App\Http\Resources\UserResource;
use App\Models\Task;
use App\Models\User;
use App\Services\TaskService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TaskController extends Controller
{
    private const PRIORITY_ORDER = "CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END";

    private const LIST_RELATIONS = [
        'assignee:id,name,role,job_title,department_id',
        'assignee.department:id,name,slug',
        'creator:id,name,role',
        'department:id,name,slug',
        'delegatedBy:id,name,role',
        'delegatedTo:id,name,role',
        'shares.user:id,name,role,job_title,department_id',
    ];

    public function __construct(private readonly TaskService $service)
    {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Task::class);

        $filters = $request->validate([
            'status' => ['nullable', Rule::in(array_merge(Task::STATUSES, ['open']))],
            'priority' => ['nullable', Rule::in(Task::PRIORITIES)],
            'assignee_id' => ['nullable', 'integer'],
            'department_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'q' => ['nullable', 'string', 'max:100'],
            'visibility' => ['nullable', Rule::in(Task::VISIBILITIES)],
            'scope' => ['nullable', Rule::in(['mine', 'department', 'all', 'shared'])],
            'sort' => ['nullable', Rule::in(['priority', 'due_date', 'created_at'])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);

        $user = $request->user();
        $query = $this->baseQuery($request);

        if (($filters['status'] ?? null) === 'open') {
            $query->whereIn('status', Task::OPEN_STATUSES);
        } elseif (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (! empty($filters['priority'])) {
            $query->where('priority', $filters['priority']);
        }

        if (! empty($filters['assignee_id'])) {
            $query->where('assignee_id', $filters['assignee_id']);
        }

        if (! empty($filters['department_id'])) {
            $query->where('department_id', $filters['department_id']);
        }

        if (! empty($filters['visibility'])) {
            $query->where('visibility', $filters['visibility']);
        }

        if (! empty($filters['from'])) {
            $query->whereDate('due_date', '>=', $filters['from']);
        }

        if (! empty($filters['to'])) {
            $query->whereDate('due_date', '<=', $filters['to']);
        }

        if (! empty($filters['q'])) {
            $search = trim($filters['q']);
            $query->where(function (Builder $query) use ($search) {
                $query->where('title', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
            });
        }

        if (($filters['scope'] ?? null) === 'mine') {
            $query->where('assignee_id', $user->id);
        } elseif (($filters['scope'] ?? null) === 'department') {
            $query->where('department_id', $user->department_id)
                ->where('visibility', Task::VISIBILITY_DEPARTMENT);
        } elseif (($filters['scope'] ?? null) === 'shared') {
            $query->whereHas('shares', fn (Builder $q) => $q->where('user_id', $user->id));
        }

        match ($filters['sort'] ?? 'priority') {
            'due_date' => $query
                ->orderByRaw('due_date IS NULL')
                ->orderBy('due_date')
                ->orderBy('due_time'),
            'created_at' => $query->latest(),
            default => $query
                ->orderByRaw(self::PRIORITY_ORDER)
                ->orderByRaw('due_date IS NULL')
                ->orderBy('due_date')
                ->orderBy('due_time'),
        };

        $perPage = (int) ($filters['per_page'] ?? 20);
        $tasks = $query->paginate($perPage)->withQueryString();

        return TaskResource::collection($tasks);
    }

    public function assignableUsers(Request $request): AnonymousResourceCollection
    {
        $user = $request->user();

        $candidates = User::query()
            ->active()
            ->whereNull('left_at')
            ->with(['department:id,name,slug', 'manager:id,name,role', 'roles'])
            ->orderBy('name')
            ->get()
            ->filter(fn (User $candidate) => $user->can('assignTo', [Task::class, $candidate]))
            ->values();

        return UserResource::collection($candidates);
    }

    public function store(StoreTaskRequest $request): JsonResponse
    {
        $task = $this->service->create($request->user(), $request->validated());

        return (new TaskResource($this->loadTask($task)))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Task $task): TaskResource
    {
        $this->authorize('view', $task);

        $task->load([
            'assignee.department',
            'creator',
            'department',
            'delegatedBy',
            'delegatedTo',
            'delegatedFrom:id,title',
            'shares.user',
            'comments.user',
            'attachments.user',
        ])->loadCount('comments');

        return new TaskResource($task);
    }

    public function update(UpdateTaskRequest $request, Task $task): TaskResource
    {
        $data = $request->validated();

        if (array_key_exists('assignee_id', $data) && (int) $data['assignee_id'] !== $task->assignee_id) {
            $assignee = User::findOrFail($data['assignee_id']);
            $this->authorize('assignTo', [Task::class, $assignee]);
        }

        $task = $this->service->update($task, $data, $request->user());

        return new TaskResource($this->loadTask($task));
    }

    public function updateStatus(UpdateTaskStatusRequest $request, Task $task): TaskResource
    {
        $this->authorize('updateStatus', $task);

        $task = $this->service->updateStatus($task, $request->validated('status'));

        return new TaskResource($this->loadTask($task));
    }

    public function destroy(Request $request, Task $task): JsonResponse
    {
        $this->authorize('delete', $task);

        $task->delete();

        return response()->json(null, 204);
    }

    public function delegate(Request $request, Task $task): JsonResponse
    {
        $this->authorize('delegate', $task);

        $data = $request->validate([
            'delegate_to_id' => ['required', 'integer', Rule::exists('users', 'id')->where('is_active', true)],
            'note' => ['nullable', 'string', 'max:300'],
        ]);

        $target = User::findOrFail($data['delegate_to_id']);
        $this->authorize('delegateTo', [Task::class, $target]);

        if ((int) $target->id === (int) $task->assignee_id) {
            throw ValidationException::withMessages([
                'delegate_to_id' => 'این تسک هم‌اکنون به همین کاربر سپرده شده است.',
            ]);
        }

        $newTask = $this->service->delegate($task, $request->user(), $target);

        return (new TaskResource($this->loadTask($newTask)))
            ->response()
            ->setStatusCode(201);
    }

    public function share(Request $request, Task $task): TaskResource
    {
        $this->authorize('share', $task);

        $data = $request->validate([
            'user_ids' => ['required', 'array', 'min:1'],
            'user_ids.*' => ['integer', 'distinct', Rule::exists('users', 'id')->where('is_active', true)],
        ]);

        foreach ($data['user_ids'] as $userId) {
            if ((int) $userId === (int) $task->assignee_id || (int) $userId === (int) $request->user()->id) {
                continue;
            }

            $task->shares()->firstOrCreate(
                ['user_id' => $userId],
                ['shared_by_id' => $request->user()->id]
            );
        }

        return new TaskResource($this->loadTask($task->fresh()));
    }

    public function unshare(Request $request, Task $task, User $user): JsonResponse
    {
        $this->authorize('share', $task);

        $task->shares()->where('user_id', $user->id)->delete();

        return response()->json(null, 204);
    }

    public function delegated(Request $request): AnonymousResourceCollection
    {
        $user = $request->user();

        $query = Task::onlyTrashed()
            ->whereNotNull('delegated_at')
            ->with(self::LIST_RELATIONS)
            ->withCount('comments')
            ->orderByDesc('delegated_at');

        if (! $user->isOwner()) {
            $query->where('delegated_by_id', $user->id);
        }

        return TaskResource::collection($query->get());
    }

    public function trash(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewTrash', Task::class);

        $tasks = Task::onlyTrashed()
            ->with(self::LIST_RELATIONS)
            ->withCount('comments')
            ->orderByDesc('deleted_at')
            ->get();

        return TaskResource::collection($tasks);
    }

    public function restore(Request $request, Task $task): TaskResource
    {
        $this->authorize('restore', $task);

        $task->forceFill([
            'delegated_at' => null,
            'delegated_by_id' => null,
            'delegated_to_id' => null,
        ])->save();

        $task->restore();

        return new TaskResource($this->loadTask($task->fresh()));
    }

    public function forceDelete(Request $request, Task $task): JsonResponse
    {
        $this->authorize('forceDelete', $task);

        $task->forceDelete();

        return response()->json(null, 204);
    }

    public function calendar(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Task::class);

        $validated = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'month' => ['nullable', 'date_format:Y-m'],
        ]);

        $from = $validated['from'] ?? null;
        $to = $validated['to'] ?? null;

        if (! $from || ! $to) {
            $month = $validated['month'] ?? now()->format('Y-m');
            $start = Carbon::createFromFormat('Y-m-d', $month . '-01')->startOfMonth();
            $from = $start->toDateString();
            $to = $start->copy()->endOfMonth()->toDateString();
        }

        $tasks = $this->baseQuery($request)
            ->whereNotNull('due_date')
            ->whereDate('due_date', '>=', $from)
            ->whereDate('due_date', '<=', $to)
            ->orderByRaw(self::PRIORITY_ORDER)
            ->orderBy('due_time')
            ->get();

        $days = $tasks
            ->groupBy(fn (Task $task) => $task->due_date->format('Y-m-d'))
            ->map(function ($items, $date) use ($request) {
                $priorities = array_fill_keys(Task::PRIORITIES, 0);

                foreach ($items as $item) {
                    $priorities[$item->priority]++;
                }

                return [
                    'date' => $date,
                    'total' => $items->count(),
                    'done' => $items->where('status', Task::STATUS_DONE)->count(),
                    'overdue' => $items->filter->isOverdue()->count(),
                    'priorities' => $priorities,
                    'tasks' => TaskResource::collection($items->values())->resolve($request),
                ];
            })
            ->values();

        return response()->json([
            'data' => [
                'from' => $from,
                'to' => $to,
                'days' => $days,
            ],
        ]);
    }

    public function grouped(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'by' => ['nullable', Rule::in(['priority', 'assignee'])],
            'status' => ['nullable', Rule::in(array_merge(Task::STATUSES, ['all', 'open']))],
        ]);

        $by = $validated['by'] ?? 'priority';

        if ($by === 'assignee') {
            $this->authorize('groupByAssignee', Task::class);
        }

        $query = $this->baseQuery($request);

        if (($validated['status'] ?? 'open') === 'open') {
            $query->whereIn('status', Task::OPEN_STATUSES);
        } elseif (($validated['status'] ?? null) !== 'all') {
            $query->where('status', $validated['status']);
        }

        $tasks = $query
            ->orderByRaw(self::PRIORITY_ORDER)
            ->orderByRaw('due_date IS NULL')
            ->orderBy('due_date')
            ->orderBy('due_time')
            ->get();

        if ($by === 'priority') {
            $groups = collect(Task::PRIORITIES)->map(fn (string $priority) => [
                'key' => $priority,
                'tasks' => TaskResource::collection(
                    $tasks->where('priority', $priority)->values()
                )->resolve($request),
            ])->values();
        } else {
            $groups = $tasks
                ->groupBy('assignee_id')
                ->map(function ($items) use ($request) {
                    $assignee = $items->first()?->assignee;

                    return [
                        'key' => $assignee?->id,
                        'user' => $assignee ? (new UserResource($assignee))->resolve($request) : null,
                        'tasks' => TaskResource::collection($items->values())->resolve($request),
                    ];
                })
                ->values();
        }

        return response()->json([
            'data' => [
                'by' => $by,
                'groups' => $groups,
            ],
        ]);
    }

    private function baseQuery(Request $request): Builder
    {
        return Task::query()
            ->visibleTo($request->user())
            ->with(self::LIST_RELATIONS)
            ->withCount('comments');
    }

    private function loadTask(Task $task): Task
    {
        return $task->load([
            'assignee.department',
            'creator',
            'department',
            'delegatedBy:id,name,role',
            'delegatedTo:id,name,role',
            'delegatedFrom:id,title',
            'shares.user:id,name,role,job_title,department_id',
        ])->loadCount('comments');
    }
}
