<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\TaskResource;
use App\Http\Resources\UserResource;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    private const PRIORITY_ORDER = "CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END";

    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        $base = Task::query()->visibleTo($user);
        $today = now()->toDateString();
        $tomorrow = now()->addDay()->toDateString();

        $stats = [
            'open' => (clone $base)->whereIn('status', Task::OPEN_STATUSES)->count(),
            'in_progress' => (clone $base)->where('status', Task::STATUS_IN_PROGRESS)->count(),
            'done_week' => (clone $base)
                ->where('status', Task::STATUS_DONE)
                ->where('completed_at', '>=', now()->startOfWeek())
                ->count(),
            'overdue' => (clone $base)
                ->whereIn('status', Task::OPEN_STATUSES)
                ->whereNotNull('due_date')
                ->whereDate('due_date', '<', $today)
                ->count(),
            'today' => (clone $base)
                ->whereIn('status', Task::OPEN_STATUSES)
                ->whereDate('due_date', $today)
                ->count(),
            'tomorrow' => (clone $base)
                ->whereIn('status', Task::OPEN_STATUSES)
                ->whereDate('due_date', $tomorrow)
                ->count(),
        ];

        $priorityCounts = array_fill_keys(Task::PRIORITIES, 0);

        (clone $base)
            ->whereIn('status', Task::OPEN_STATUSES)
            ->selectRaw('priority, count(*) as aggregate')
            ->groupBy('priority')
            ->pluck('aggregate', 'priority')
            ->each(function ($count, $priority) use (&$priorityCounts) {
                if (array_key_exists($priority, $priorityCounts)) {
                    $priorityCounts[$priority] = (int) $count;
                }
            });

        $with = [
            'assignee:id,name,role,job_title,department_id',
            'assignee.department:id,name,slug',
            'creator:id,name,role',
            'department:id,name,slug',
        ];

        $tomorrowTasks = (clone $base)
            ->whereDate('due_date', $tomorrow)
            ->whereIn('status', Task::OPEN_STATUSES)
            ->with($with)
            ->orderByRaw(self::PRIORITY_ORDER)
            ->orderBy('due_time')
            ->get();

        $mine = (clone $base)
            ->where('assignee_id', $user->id)
            ->whereIn('status', Task::OPEN_STATUSES)
            ->with($with)
            ->orderByRaw(self::PRIORITY_ORDER)
            ->orderByRaw('due_date IS NULL')
            ->orderBy('due_date')
            ->orderBy('due_time')
            ->limit(6)
            ->get();

        $team = null;

        if ($user->isManager()) {
            $team = [
                'users_count' => User::query()
                    ->active()
                    ->whereIn('role', [User::ROLE_SUPERVISOR, User::ROLE_EMPLOYEE])
                    ->count(),
                'open_tasks' => Task::query()->whereIn('status', Task::OPEN_STATUSES)->count(),
            ];
        }

        return response()->json([
            'data' => [
                'stats' => $stats,
                'priorities' => $priorityCounts,
                'tomorrow_date' => $tomorrow,
                'tomorrow' => TaskResource::collection($tomorrowTasks)->resolve($request),
                'mine' => TaskResource::collection($mine)->resolve($request),
                'team' => $team,
            ],
        ]);
    }
}
