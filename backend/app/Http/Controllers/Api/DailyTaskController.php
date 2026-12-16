<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DailyTaskOccurrenceResource;
use App\Http\Resources\DailyTaskTemplateResource;
use App\Models\DailyTaskOccurrence;
use App\Models\DailyTaskTemplate;
use App\Services\DailyTaskService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class DailyTaskController extends Controller
{
    public function __construct(private readonly DailyTaskService $service)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'user_id' => ['nullable', 'integer'],
            'template_id' => ['nullable', 'integer'],
            'scope' => ['nullable', Rule::in(['all', 'mine'])],
        ]);

        $from = isset($data['from'])
            ? Carbon::createFromFormat('Y-m-d', $data['from'])->startOfDay()
            : (isset($data['date'])
                ? Carbon::createFromFormat('Y-m-d', $data['date'])->startOfDay()
                : now()->startOfDay());
        $to = isset($data['to'])
            ? Carbon::createFromFormat('Y-m-d', $data['to'])->startOfDay()
            : $from->copy();

        if ($from->gt($to)) {
            throw ValidationException::withMessages(['from' => 'تاریخ شروع باید قبل یا مساوی تاریخ پایان باشد.']);
        }

        if ($from->diffInDays($to) > DailyTaskService::MAX_RANGE_DAYS) {
            throw ValidationException::withMessages(['to' => 'بازهٔ تاریخ حداکثر '.DailyTaskService::MAX_RANGE_DAYS.' روز است.']);
        }

        $this->service->syncRange($from, $to);

        $user = $request->user();
        $query = DailyTaskOccurrence::query()
            ->with(['template.department:id,name', 'user:id,name,job_title,department_id', 'completedBy:id,name'])
            ->whereDate('due_date', '>=', $from->toDateString())
            ->whereDate('due_date', '<=', $to->toDateString())
            ->orderBy('due_date')
            ->orderBy('id');

        if (($data['scope'] ?? null) === 'mine') {
            $query->where('user_id', $user->id);
        }

        if (! empty($data['user_id'])) {
            $query->where('user_id', (int) $data['user_id']);
        }

        if (! empty($data['template_id'])) {
            $query->where('daily_task_template_id', (int) $data['template_id']);
        }

        return response()->json([
            'data' => DailyTaskOccurrenceResource::collection($query->get())->resolve($request),
            'meta' => [
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'can_manage' => $user->isManager(),
            ],
        ]);
    }

    public function templates(Request $request): JsonResponse
    {
        $templates = DailyTaskTemplate::query()
            ->with(['department:id,name,slug', 'users:id,name,job_title,department_id'])
            ->orderByDesc('is_active')
            ->orderBy('title')
            ->get();

        return response()->json([
            'data' => DailyTaskTemplateResource::collection($templates)->resolve($request),
            'meta' => ['can_manage' => $request->user()->isManager()],
        ]);
    }

    public function storeTemplate(Request $request): JsonResponse
    {
        $this->ensureManager($request);

        $data = $this->validateTemplate($request, true);
        $template = DB::transaction(function () use ($data, $request) {
            $template = DailyTaskTemplate::create([
                'title' => trim($data['title']),
                'description' => isset($data['description']) ? trim((string) $data['description']) : null,
                'department_id' => $data['department_id'] ?? null,
                'priority' => $data['priority'] ?? 'medium',
                'is_active' => (bool) ($data['is_active'] ?? true),
                'recurrence' => $data['recurrence'],
                'weekdays' => $data['weekdays'] ?? null,
                'day_of_month' => $data['day_of_month'] ?? null,
                'assignee_mode' => $data['assignee_mode'] ?? 'fixed',
                'start_date' => $data['start_date'] ?? null,
                'end_date' => $data['end_date'] ?? null,
                'created_by_id' => $request->user()->id,
            ]);
            $this->syncUsers($template, $data['user_ids']);

            return $template;
        });

        return $this->templateResponse($template, 201);
    }

    public function updateTemplate(Request $request, DailyTaskTemplate $template): JsonResponse
    {
        $this->ensureManager($request);

        $data = $this->validateTemplate($request, false);
        DB::transaction(function () use ($template, $data, $request) {
            $recurrence = $data['recurrence'] ?? $template->recurrence;
            $weekdays = array_key_exists('weekdays', $data) ? $data['weekdays'] : $template->weekdays;
            $dayOfMonth = array_key_exists('day_of_month', $data) ? $data['day_of_month'] : $template->day_of_month;
            $this->assertRecurrenceConfig($recurrence, $weekdays, $dayOfMonth);

            $template->fill([
                'title' => array_key_exists('title', $data) ? trim($data['title']) : $template->title,
                'description' => array_key_exists('description', $data) ? (isset($data['description']) ? trim((string) $data['description']) : null) : $template->description,
                'department_id' => array_key_exists('department_id', $data) ? $data['department_id'] : $template->department_id,
                'priority' => $data['priority'] ?? $template->priority,
                'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : $template->is_active,
                'recurrence' => $recurrence,
                'weekdays' => $weekdays,
                'day_of_month' => $dayOfMonth,
                'assignee_mode' => $data['assignee_mode'] ?? $template->assignee_mode,
                'start_date' => array_key_exists('start_date', $data) ? $data['start_date'] : $template->start_date?->format('Y-m-d'),
                'end_date' => array_key_exists('end_date', $data) ? $data['end_date'] : $template->end_date?->format('Y-m-d'),
            ]);
            $this->assertDateRange($template->start_date?->format('Y-m-d'), $template->end_date?->format('Y-m-d'));
            $template->save();

            if (array_key_exists('user_ids', $data)) {
                $this->syncUsers($template, $data['user_ids']);
            }
        });

        return $this->templateResponse($template->fresh(), 200);
    }

    public function destroyTemplate(Request $request, DailyTaskTemplate $template): JsonResponse
    {
        $this->ensureManager($request);
        $template->delete();

        return response()->json(null, 204);
    }

    public function completeOccurrence(Request $request, DailyTaskOccurrence $occurrence): JsonResponse
    {
        $user = $request->user();
        $isAssigned = (int) $occurrence->user_id === (int) $user->id;
        abort_unless($isAssigned || $user->isManager(), 403, 'فقط مسئول همان کار یا مدیر می‌تواند وضعیت را تغییر دهد.');

        $data = $request->validate([
            'status' => ['nullable', Rule::in(DailyTaskOccurrence::STATUSES)],
            'note' => ['nullable', 'string', 'max:2000'],
        ]);

        $status = $data['status'] ?? DailyTaskOccurrence::STATUS_DONE;
        $occurrence->status = $status;

        if ($status === DailyTaskOccurrence::STATUS_DONE) {
            $occurrence->completed_at = now();
            $occurrence->completed_by_id = $user->id;
        } else {
            $occurrence->completed_at = null;
            $occurrence->completed_by_id = null;
        }

        if (array_key_exists('note', $data)) {
            $occurrence->note = $data['note'];
        }
        $occurrence->save();

        $occurrence->load(['template.department:id,name', 'user:id,name,job_title,department_id', 'completedBy:id,name']);

        return response()->json([
            'data' => (new DailyTaskOccurrenceResource($occurrence))->resolve($request),
        ]);
    }

    private function ensureManager(Request $request): void
    {
        abort_unless($request->user()->isManager(), 403, 'مدیریت جدول کارهای روزانه فقط برای مدیران و مدیرعامل است.');
    }

    private function validateTemplate(Request $request, bool $creating): array
    {
        $data = $request->validate([
            'title' => [$creating ? 'required' : 'sometimes', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:2000'],
            'department_id' => ['nullable', 'integer', 'exists:departments,id'],
            'priority' => ['nullable', Rule::in(DailyTaskTemplate::PRIORITIES)],
            'is_active' => ['nullable', 'boolean'],
            'recurrence' => [$creating ? 'required' : 'sometimes', Rule::in(DailyTaskTemplate::RECURRENCES)],
            'weekdays' => ['nullable', 'array'],
            'weekdays.*' => ['integer', 'min:0', 'max:6'],
            'day_of_month' => ['nullable', 'integer', 'min:1', 'max:31'],
            'assignee_mode' => ['nullable', Rule::in(DailyTaskTemplate::ASSIGNEE_MODES)],
            'start_date' => ['nullable', 'date_format:Y-m-d'],
            'end_date' => ['nullable', 'date_format:Y-m-d'],
            'user_ids' => [$creating ? 'required' : 'sometimes', 'array', 'min:1'],
            'user_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('users', 'id')->where(fn ($query) => $query
                    ->where('is_active', true)
                    ->whereNull('left_at')),
            ],
        ]);

        $recurrence = $data['recurrence'] ?? null;
        if ($recurrence !== null) {
            $this->assertRecurrenceConfig(
                $recurrence,
                $data['weekdays'] ?? null,
                $data['day_of_month'] ?? null
            );
        }

        $this->assertDateRange($data['start_date'] ?? null, $data['end_date'] ?? null);

        return $data;
    }

    private function assertRecurrenceConfig(?string $recurrence, ?array $weekdays, mixed $dayOfMonth): void
    {
        if ($recurrence === 'weekly' && count($weekdays ?? []) === 0) {
            throw ValidationException::withMessages(['weekdays' => 'برای تکرار هفتگی حداقل یک روز هفته را انتخاب کنید.']);
        }

        if ($recurrence === 'monthly' && ! $dayOfMonth) {
            throw ValidationException::withMessages(['day_of_month' => 'برای تکرار ماهانه روز ماه را مشخص کنید.']);
        }
    }

    private function assertDateRange(?string $start, ?string $end): void
    {
        if ($start && $end && $end < $start) {
            throw ValidationException::withMessages(['end_date' => 'تاریخ پایان نباید قبل از تاریخ شروع باشد.']);
        }
    }

    private function syncUsers(DailyTaskTemplate $template, array $userIds): void
    {
        $map = [];
        foreach (array_values($userIds) as $index => $userId) {
            $map[(int) $userId] = ['sort_order' => $index];
        }
        $template->users()->sync($map);
    }

    private function templateResponse(DailyTaskTemplate $template, int $status): JsonResponse
    {
        $template->load(['department:id,name,slug', 'users:id,name,job_title,department_id']);
        $fresh = DailyTaskTemplate::query()->with(['department:id,name,slug', 'users:id,name,job_title,department_id'])->findOrFail($template->id);

        return response()->json([
            'data' => (new DailyTaskTemplateResource($fresh))->resolve(request()),
        ], $status);
    }
}
