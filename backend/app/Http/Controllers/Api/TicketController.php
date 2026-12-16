<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\TicketResource;
use App\Models\Department;
use App\Models\Task;
use App\Models\Ticket;
use App\Models\TicketAttachment;
use App\Models\TicketDepartment;
use App\Models\TicketEvent;
use App\Models\TicketRecipient;
use App\Models\TicketReply;
use App\Models\TicketTask;
use App\Models\TicketTransfer;
use App\Models\User;
use App\Services\TicketAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TicketController extends Controller
{
    private const LIST_RELATIONS = [
        'creator:id,name,role,job_title,department_id',
        'recipients.user:id,name,role,job_title,department_id',
        'departmentRecipients.department:id,name,slug,is_high_priority',
        'taskTags.task',
        'replies.user:id,name,role',
    ];

    private const DETAIL_RELATIONS = [
        'creator:id,name,role,job_title,department_id',
        'creator.department:id,name,slug',
        'recipients.user:id,name,role,job_title,department_id',
        'departmentRecipients.department:id,name,slug,is_high_priority',
        'taskTags.task',
        'replies.user:id,name,role,job_title',
        'replies.attachments.user:id,name,role',
        'attachments.user:id,name,role',
        'transfers.fromUser:id,name,role',
        'transfers.toUser:id,name,role',
        'transfers.toDepartment:id,name,slug',
        'events.user:id,name,role',
    ];

    public function __construct(private readonly TicketAccessService $access)
    {
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $user = $request->user();

        $filters = $request->validate([
            'status' => ['nullable', Rule::in(Ticket::STATUSES)],
            'priority' => ['nullable', Rule::in(Ticket::PRIORITIES)],
            'category' => ['nullable', Rule::in(Ticket::CATEGORIES)],
            'department_id' => ['nullable', 'integer'],
            'creator_id' => ['nullable', 'integer'],
            'recipient_id' => ['nullable', 'integer'],
            'unread' => ['nullable', 'boolean'],
            'q' => ['nullable', 'string', 'max:255'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'due_from' => ['nullable', 'date_format:Y-m-d'],
            'due_to' => ['nullable', 'date_format:Y-m-d'],
            'sort' => ['nullable', Rule::in(['latest', 'oldest', 'priority'])],
        ]);

        $query = Ticket::query()
            ->with(self::LIST_RELATIONS)
            ->withCount('replies');

        if (! $user->isOwner()) {
            $query->where(function ($query) use ($user) {
                $query->where('creator_id', $user->id)
                    ->orWhereHas('recipients', fn ($q) => $q->where('user_id', $user->id));

                if ($user->department_id) {
                    $query->orWhereHas('departmentRecipients', fn ($q) => $q->where('department_id', $user->department_id));
                }
            });
        }

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }
        if (! empty($filters['priority'])) {
            $query->where('priority', $filters['priority']);
        }
        if (! empty($filters['category'])) {
            $query->where('category', $filters['category']);
        }
        if (! empty($filters['department_id'])) {
            $query->whereHas('departmentRecipients', fn ($q) => $q->where('department_id', (int) $filters['department_id']));
        }
        if (! empty($filters['creator_id'])) {
            $query->where('creator_id', (int) $filters['creator_id']);
        }
        if (! empty($filters['recipient_id'])) {
            $query->whereHas('recipients', fn ($q) => $q->where('user_id', (int) $filters['recipient_id']));
        }
        if (array_key_exists('unread', $filters) && $filters['unread'] !== null && (bool) $filters['unread'] === true) {
            $query->whereHas('recipients', fn ($q) => $q
                ->where('user_id', $user->id)
                ->whereNull('read_at'));
        }
        if (! empty($filters['q'])) {
            $term = '%'.str_replace('%', '\\%', trim($filters['q'])).'%';
            $query->where(function ($q) use ($term) {
                $q->where('subject', 'like', $term)
                    ->orWhere('body', 'like', $term)
                    ->orWhere('code', 'like', $term);
            });
        }
        if (! empty($filters['from'])) {
            $query->whereDate('created_at', '>=', $filters['from']);
        }
        if (! empty($filters['to'])) {
            $query->whereDate('created_at', '<=', $filters['to']);
        }
        if (! empty($filters['due_from'])) {
            $query->whereDate('due_date', '>=', $filters['due_from']);
        }
        if (! empty($filters['due_to'])) {
            $query->whereDate('due_date', '<=', $filters['due_to']);
        }

        $sort = $filters['sort'] ?? 'latest';
        if ($sort === 'oldest') {
            $query->oldest();
        } elseif ($sort === 'priority') {
            $query->orderByRaw("CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END")
                ->latest();
        } else {
            $query->latest();
        }

        return TicketResource::collection($query->get());
    }

    public function targets(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $this->access->targetsFor($request->user()),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorize('create', Ticket::class);

        $data = $request->validate([
            'subject' => ['required', 'string', 'max:180'],
            'body' => ['required', 'string', 'max:5000'],
            'category' => ['required', Rule::in(Ticket::CATEGORIES)],
            'priority' => ['required', Rule::in(Ticket::PRIORITIES)],
            'scope' => ['nullable', Rule::in(Ticket::SCOPES)],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
            'recipient_ids' => ['nullable', 'array'],
            'recipient_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('users', 'id')->where(fn ($query) => $query
                    ->where('is_active', true)
                    ->whereNull('left_at')),
            ],
            'department_ids' => ['nullable', 'array'],
            'department_ids.*' => ['integer', 'distinct', 'exists:departments,id'],
            'task_ids' => ['nullable', 'array', 'max:10'],
            'task_ids.*' => ['integer', 'distinct', Rule::exists('tasks', 'id')->whereNull('deleted_at')],
            'attachments' => ['nullable', 'array', 'max:5'],
            'attachments.*' => ['file', 'max:10240'],
        ]);

        /** @var User $user */
        $user = $request->user();
        $scope = $data['scope'] ?? Ticket::SCOPE_SELECTED;

        $recipientIds = array_values(array_filter(
            $data['recipient_ids'] ?? [],
            fn ($id) => (int) $id !== (int) $user->id
        ));
        $departmentIds = array_values(array_unique($data['department_ids'] ?? []));
        $taskIds = array_values(array_unique($data['task_ids'] ?? []));

        $this->access->validateTargets($user, $recipientIds, $departmentIds, $scope);

        if ($scope === Ticket::SCOPE_ALL) {
            $departmentIds = Department::query()->pluck('id')->map(fn ($id) => (int) $id)->all();
        } elseif (count($recipientIds) === 0 && count($departmentIds) === 0) {
            throw ValidationException::withMessages([
                'recipient_ids' => 'حداقل یک بخش یا یک کاربر را به‌عنوان گیرندهٔ تیکت انتخاب کنید.',
            ]);
        }

        if (count($taskIds) > 0) {
            $visibleCount = Task::query()->visibleTo($user)->whereIn('id', $taskIds)->count();

            if ($visibleCount !== count($taskIds)) {
                throw ValidationException::withMessages([
                    'task_ids' => 'برخی از تسک‌های انتخاب‌شده برای شما قابل مشاهده نیستند.',
                ]);
            }
        }

        $ticket = DB::transaction(function () use ($data, $user, $recipientIds, $departmentIds, $taskIds, $scope, $request) {
            $ticket = Ticket::create([
                'creator_id' => $user->id,
                'subject' => trim($data['subject']),
                'body' => trim($data['body']),
                'category' => $data['category'],
                'priority' => $data['priority'],
                'scope' => $scope,
                'due_date' => $data['due_date'] ?? null,
                'status' => Ticket::STATUS_OPEN,
            ]);

            $ticket->code = 'TK-'.str_pad((string) $ticket->id, 6, '0', STR_PAD_LEFT);
            $ticket->save();

            foreach ($departmentIds as $departmentId) {
                TicketDepartment::create([
                    'ticket_id' => $ticket->id,
                    'department_id' => $departmentId,
                ]);
            }

            $allRecipients = $recipientIds;

            if ($scope === Ticket::SCOPE_ALL) {
                $allRecipients = User::query()
                    ->where('is_active', true)
                    ->whereNull('left_at')
                    ->pluck('id')
                    ->all();
            } elseif (count($departmentIds) > 0) {
                $departmentMembers = User::query()
                    ->whereIn('department_id', $departmentIds)
                    ->where('is_active', true)
                    ->whereNull('left_at')
                    ->pluck('id')
                    ->all();

                $allRecipients = array_merge($allRecipients, $departmentMembers);
            }

            $allRecipients = array_values(array_unique(array_filter(
                $allRecipients,
                fn ($id) => (int) $id !== (int) $user->id
            )));

            foreach ($allRecipients as $recipientId) {
                TicketRecipient::create([
                    'ticket_id' => $ticket->id,
                    'user_id' => $recipientId,
                ]);
            }

            foreach ($taskIds as $taskId) {
                TicketTask::create([
                    'ticket_id' => $ticket->id,
                    'task_id' => $taskId,
                ]);
            }

            $this->saveAttachments($ticket, $request->file('attachments', []), $user);

            TicketEvent::create([
                'ticket_id' => $ticket->id,
                'user_id' => $user->id,
                'type' => 'created',
                'description' => $scope === Ticket::SCOPE_ALL ? 'تیکت برای همهٔ کاربران و دپارتمان‌ها ایجاد شد.' : 'تیکت ایجاد شد.',
                'payload' => [
                    'scope' => $scope,
                    'department_ids' => $departmentIds,
                    'recipient_count' => count($allRecipients),
                ],
            ]);

            return $ticket;
        });

        return (new TicketResource($ticket->load(self::DETAIL_RELATIONS)))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('view', $ticket);

        $this->markRead($ticket, $request->user());

        return new TicketResource($ticket->load(self::DETAIL_RELATIONS)->loadCount('replies'));
    }

    public function reply(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('reply', $ticket);

        abort_if($ticket->status === Ticket::STATUS_CLOSED, 403, 'این تیکت بسته شده است و امکان پاسخ ندارد.');

        $data = $request->validate([
            'body' => ['required', 'string', 'max:5000'],
            'attachments' => ['nullable', 'array', 'max:5'],
            'attachments.*' => ['file', 'max:10240'],
        ]);

        $user = $request->user();

        DB::transaction(function () use ($ticket, $user, $data, $request) {
            $reply = TicketReply::create([
                'ticket_id' => $ticket->id,
                'user_id' => $user->id,
                'body' => trim($data['body']),
            ]);

            $this->saveAttachments($ticket, $request->file('attachments', []), $user, $reply->id);

            if ((int) $ticket->creator_id === (int) $user->id) {
                $ticket->status = Ticket::STATUS_OPEN;
            } else {
                $ticket->status = Ticket::STATUS_ANSWERED;
            }

            $ticket->save();

            TicketEvent::create([
                'ticket_id' => $ticket->id,
                'user_id' => $user->id,
                'type' => 'replied',
                'description' => 'پاسخ جدیدی ثبت شد.',
            ]);

            $this->markRead($ticket, $user);
        });

        return new TicketResource($ticket->fresh()->load(self::DETAIL_RELATIONS)->loadCount('replies'));
    }

    public function pass(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('pass', $ticket);

        $data = $request->validate([
            'to_user_ids' => ['nullable', 'array'],
            'to_user_ids.*' => [
                'integer',
                'distinct',
                Rule::exists('users', 'id')->where(fn ($query) => $query
                    ->where('is_active', true)
                    ->whereNull('left_at')),
            ],
            'to_department_ids' => ['nullable', 'array'],
            'to_department_ids.*' => ['integer', 'distinct', 'exists:departments,id'],
            'to_all' => ['nullable', 'boolean'],
            'note' => ['nullable', 'string', 'max:2000'],
        ]);

        $user = $request->user();
        $toAll = (bool) ($data['to_all'] ?? false);
        $userIds = array_values(array_unique($data['to_user_ids'] ?? []));
        $departmentIds = array_values(array_unique($data['to_department_ids'] ?? []));

        if (! $toAll && count($userIds) === 0 && count($departmentIds) === 0) {
            throw ValidationException::withMessages([
                'to_user_ids' => 'حداقل یک کاربر یا دپارتمان را برای پاس‌دادن تیکت انتخاب کنید.',
            ]);
        }

        DB::transaction(function () use ($ticket, $user, $toAll, $userIds, $departmentIds, $data) {
            if ($toAll) {
                $departmentIds = Department::query()->pluck('id')->map(fn ($id) => (int) $id)->all();
                $userIds = User::query()
                    ->where('is_active', true)
                    ->whereNull('left_at')
                    ->pluck('id')
                    ->map(fn ($id) => (int) $id)
                    ->all();
            }

            $departmentMemberIds = count($departmentIds) > 0
                ? User::query()
                    ->whereIn('department_id', $departmentIds)
                    ->where('is_active', true)
                    ->whereNull('left_at')
                    ->pluck('id')
                    ->map(fn ($id) => (int) $id)
                    ->all()
                : [];

            $allUserIds = array_values(array_unique(array_filter(
                array_merge($userIds, $departmentMemberIds),
                fn ($id) => (int) $id !== (int) $user->id
            )));

            foreach ($departmentIds as $departmentId) {
                TicketDepartment::query()->firstOrCreate([
                    'ticket_id' => $ticket->id,
                    'department_id' => $departmentId,
                ]);
            }

            foreach ($allUserIds as $recipientId) {
                TicketRecipient::query()->firstOrCreate([
                    'ticket_id' => $ticket->id,
                    'user_id' => $recipientId,
                ]);
            }

            if ($toAll) {
                TicketTransfer::create([
                    'ticket_id' => $ticket->id,
                    'from_user_id' => $user->id,
                    'to_all' => true,
                    'note' => $data['note'] ?? null,
                ]);
            } else {
                foreach ($userIds as $targetUserId) {
                    TicketTransfer::create([
                        'ticket_id' => $ticket->id,
                        'from_user_id' => $user->id,
                        'to_user_id' => $targetUserId,
                        'note' => $data['note'] ?? null,
                    ]);
                }

                foreach ($departmentIds as $departmentId) {
                    TicketTransfer::create([
                        'ticket_id' => $ticket->id,
                        'from_user_id' => $user->id,
                        'to_department_id' => $departmentId,
                        'note' => $data['note'] ?? null,
                    ]);
                }
            }

            $ticket->status = Ticket::STATUS_OPEN;
            $ticket->closed_at = null;
            $ticket->save();

            TicketEvent::create([
                'ticket_id' => $ticket->id,
                'user_id' => $user->id,
                'type' => 'passed',
                'description' => $toAll
                    ? 'تیکت به همهٔ کاربران و دپارتمان‌ها پاس داده شد.'
                    : 'تیکت پاس داده شد.',
                'payload' => [
                    'to_all' => $toAll,
                    'user_ids' => $userIds,
                    'department_ids' => $departmentIds,
                    'note' => $data['note'] ?? null,
                ],
            ]);
        });

        return new TicketResource($ticket->fresh()->load(self::DETAIL_RELATIONS)->loadCount('replies'));
    }

    public function updateStatus(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('changeStatus', $ticket);

        $data = $request->validate([
            'status' => ['required', Rule::in(Ticket::STATUSES)],
        ]);

        $old = $ticket->status;
        $ticket->status = $data['status'];
        $ticket->closed_at = $data['status'] === Ticket::STATUS_CLOSED ? now() : null;
        $ticket->save();

        if ($old !== $ticket->status) {
            TicketEvent::create([
                'ticket_id' => $ticket->id,
                'user_id' => $request->user()->id,
                'type' => 'status_changed',
                'description' => 'وضعیت تیکت از «'.Ticket::statusLabel($old).'» به «'.Ticket::statusLabel($ticket->status).'» تغییر کرد.',
                'payload' => ['from' => $old, 'to' => $ticket->status],
            ]);
        }

        return new TicketResource($ticket->fresh()->load(self::DETAIL_RELATIONS)->loadCount('replies'));
    }

    public function close(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('close', $ticket);

        $ticket->status = Ticket::STATUS_CLOSED;
        $ticket->closed_at = now();
        $ticket->save();

        TicketEvent::create([
            'ticket_id' => $ticket->id,
            'user_id' => $request->user()->id,
            'type' => 'closed',
            'description' => 'تیکت بسته شد.',
        ]);

        return new TicketResource($ticket->fresh()->load(self::DETAIL_RELATIONS)->loadCount('replies'));
    }

    /**
     * @param  array<int, UploadedFile>|UploadedFile|null  $files
     */
    private function saveAttachments(Ticket $ticket, array|UploadedFile|null $files, User $user, ?int $replyId = null): void
    {
        if ($files instanceof UploadedFile) {
            $files = [$files];
        }

        foreach ($files ?? [] as $file) {
            if (! $file instanceof UploadedFile) {
                continue;
            }

            $extension = $file->getClientOriginalExtension() ?: 'bin';
            $path = $file->storeAs(
                "ticket-attachments/{$ticket->id}",
                Str::uuid()->toString().'.'.$extension,
                'local'
            );

            TicketAttachment::create([
                'ticket_id' => $ticket->id,
                'ticket_reply_id' => $replyId,
                'user_id' => $user->id,
                'original_name' => $file->getClientOriginalName(),
                'path' => $path,
                'mime_type' => $file->getClientMimeType() ?: 'application/octet-stream',
                'size' => $file->getSize() ?: 0,
            ]);
        }
    }

    private function markRead(Ticket $ticket, User $user): void
    {
        if ((int) $ticket->creator_id === (int) $user->id) {
            return;
        }

        $recipient = TicketRecipient::query()->firstOrCreate(
            ['ticket_id' => $ticket->id, 'user_id' => $user->id],
            ['read_at' => now()]
        );

        if ($recipient->read_at === null) {
            $recipient->read_at = now();
            $recipient->save();
        }
    }
}
