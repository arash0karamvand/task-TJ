<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ReportResource;
use App\Models\Report;
use App\Models\ReportRecipient;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ReportController extends Controller
{
    private const RELATIONS = [
        'author.department:id,name,slug',
        'task:id,title,deleted_at',
        'manager:id,name,role',
        'department:id,name,slug',
        'summary:id,title',
        'recipients.user:id,name,role',
    ];

    public function index(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'box' => ['nullable', Rule::in(['mine', 'inbox'])],
        ]);

        $user = $request->user();
        $box = $validated['box'] ?? 'mine';

        $query = Report::query()->with(self::RELATIONS)->latest();

        if ($box === 'inbox') {
            $query->whereHas('recipients', fn ($q) => $q->where('user_id', $user->id));
        } else {
            $query->where('author_id', $user->id);
        }

        return ReportResource::collection($query->get());
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorize('create', Report::class);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'body' => ['required', 'string', 'max:10000'],
            'task_id' => ['nullable', 'integer', Rule::exists('tasks', 'id')->whereNull('deleted_at')],
            'route' => ['required', Rule::in(Report::ROUTES)],
        ]);

        /** @var User $user */
        $user = $request->user();
        $owner = User::query()->where('role', User::ROLE_OWNER)->firstOrFail();
        $manager = $user->effectiveManager();

        $task = null;
        if (! empty($data['task_id'])) {
            $task = Task::query()->visibleTo($user)->whereKey($data['task_id'])->first();

            if (! $task) {
                throw ValidationException::withMessages([
                    'task_id' => 'تسک انتخاب‌شده برای شما قابل مشاهده نیست.',
                ]);
            }
        }

        $route = $data['route'];
        $basis = null;
        $recipients = [];
        $managerIsOwner = ! $manager || $manager->isOwner();

        if ($managerIsOwner) {
            // Staff reporting directly to the CEO (online admin, CRM, warehouse, accountant, ...)
            $route = Report::ROUTE_CEO_ONLY;
            $basis = Report::BASIS_STAFF;
            $recipients[] = ['user_id' => $owner->id, 'role' => 'to'];
        } elseif ($route === Report::ROUTE_MANAGER) {
            $recipients[] = ['user_id' => $manager->id, 'role' => 'to'];
        } elseif ($route === Report::ROUTE_MANAGER_AND_CEO) {
            $recipients[] = ['user_id' => $manager->id, 'role' => 'to'];
            $recipients[] = ['user_id' => $owner->id, 'role' => 'cc'];
        } else {
            $taskFromOwner = $task
                && (int) $task->creator_id === (int) $owner->id
                && (int) $task->assignee_id === (int) $user->id;

            if ($taskFromOwner) {
                $basis = Report::BASIS_TASK_FROM_OWNER;
            } elseif ($user->can_report_direct) {
                $basis = Report::BASIS_DIRECT_PERMISSION;
            } else {
                throw ValidationException::withMessages([
                    'route' => 'ارسال مستقیم به مدیرعامل برای شما مجاز نیست؛ نه تسکی از سوی مدیرعامل به شما ارجاع شده و نه مجوز ارسال مستقیم فعال است.',
                ]);
            }

            $recipients[] = ['user_id' => $owner->id, 'role' => 'to'];
        }

        $report = DB::transaction(function () use ($data, $user, $manager, $owner, $route, $basis, $recipients) {
            $report = Report::create([
                'author_id' => $user->id,
                'task_id' => $data['task_id'] ?? null,
                'title' => trim($data['title']),
                'body' => trim($data['body']),
                'route' => $route,
                'basis' => $basis,
                'manager_id' => $manager && ! $manager->isOwner() ? $manager->id : null,
                'department_id' => $user->department_id,
            ]);

            foreach ($recipients as $recipient) {
                ReportRecipient::create([
                    'report_id' => $report->id,
                    'user_id' => $recipient['user_id'],
                    'role' => $recipient['role'],
                ]);
            }

            return $report;
        });

        return (new ReportResource($report->load(self::RELATIONS)))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Report $report): ReportResource
    {
        $this->authorize('view', $report);

        if (! $report->summary_id || ! $request->user()->isOwner()) {
            $report->recipients()
                ->where('user_id', $request->user()->id)
                ->whereNull('read_at')
                ->update(['read_at' => now()]);
        } else {
            $report->recipients()
                ->where('user_id', $request->user()->id)
                ->whereNull('read_at')
                ->update(['read_at' => now()]);
        }

        $report->load(self::RELATIONS);

        return new ReportResource($report);
    }
}
