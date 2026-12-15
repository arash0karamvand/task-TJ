<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\TicketResource;
use App\Models\Task;
use App\Models\Ticket;
use App\Models\TicketDepartment;
use App\Models\TicketRecipient;
use App\Models\TicketReply;
use App\Models\TicketTask;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class TicketController extends Controller
{
    private const RELATIONS = [
        'creator:id,name,role,job_title,department_id',
        'recipients.user:id,name,role',
        'departmentRecipients.department:id,name,slug',
        'taskTags.task',
        'replies.user:id,name,role',
    ];

    public function index(Request $request): AnonymousResourceCollection
    {
        $user = $request->user();

        $query = Ticket::query()
            ->with(self::RELATIONS)
            ->withCount('replies')
            ->latest();

        if (! $user->isOwner()) {
            $query->where(function ($query) use ($user) {
                $query->where('creator_id', $user->id)
                    ->orWhereHas('recipients', fn ($q) => $q->where('user_id', $user->id));

                if ($user->department_id) {
                    $query->orWhereHas('departmentRecipients', fn ($q) => $q->where('department_id', $user->department_id));
                }
            });
        }

        return TicketResource::collection($query->get());
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorize('create', Ticket::class);

        $data = $request->validate([
            'subject' => ['required', 'string', 'max:180'],
            'body' => ['required', 'string', 'max:5000'],
            'category' => ['required', Rule::in(Ticket::CATEGORIES)],
            'priority' => ['required', Rule::in(Ticket::PRIORITIES)],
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
        ]);

        /** @var User $user */
        $user = $request->user();

        $recipientIds = array_values(array_filter(
            $data['recipient_ids'] ?? [],
            fn ($id) => (int) $id !== (int) $user->id
        ));
        $departmentIds = array_values(array_unique($data['department_ids'] ?? []));
        $taskIds = array_values(array_unique($data['task_ids'] ?? []));

        if (count($recipientIds) === 0 && count($departmentIds) === 0) {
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

        $ticket = DB::transaction(function () use ($data, $user, $recipientIds, $departmentIds, $taskIds) {
            $ticket = Ticket::create([
                'creator_id' => $user->id,
                'subject' => trim($data['subject']),
                'body' => trim($data['body']),
                'category' => $data['category'],
                'priority' => $data['priority'],
                'status' => Ticket::STATUS_OPEN,
            ]);

            foreach ($departmentIds as $departmentId) {
                TicketDepartment::create([
                    'ticket_id' => $ticket->id,
                    'department_id' => $departmentId,
                ]);
            }

            // Direct recipients + every active member of the selected departments
            $allRecipients = $recipientIds;

            if (count($departmentIds) > 0) {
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

            return $ticket;
        });

        return (new TicketResource($ticket->load(self::RELATIONS)))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('view', $ticket);

        $this->markRead($ticket, $request->user());

        return new TicketResource($ticket->load(self::RELATIONS)->loadCount('replies'));
    }

    public function reply(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('reply', $ticket);

        abort_if($ticket->status === Ticket::STATUS_CLOSED, 403, 'این تیکت بسته شده است و امکان پاسخ ندارد.');

        $data = $request->validate([
            'body' => ['required', 'string', 'max:5000'],
        ]);

        $user = $request->user();

        DB::transaction(function () use ($ticket, $user, $data) {
            TicketReply::create([
                'ticket_id' => $ticket->id,
                'user_id' => $user->id,
                'body' => trim($data['body']),
            ]);

            if ((int) $ticket->creator_id === (int) $user->id) {
                $ticket->status = Ticket::STATUS_OPEN;
            } else {
                $ticket->status = Ticket::STATUS_ANSWERED;
            }

            $ticket->save();

            $this->markRead($ticket, $user);
        });

        return new TicketResource($ticket->fresh()->load(self::RELATIONS)->loadCount('replies'));
    }

    public function close(Request $request, Ticket $ticket): TicketResource
    {
        $this->authorize('close', $ticket);

        $ticket->status = Ticket::STATUS_CLOSED;
        $ticket->closed_at = now();
        $ticket->save();

        return new TicketResource($ticket->fresh()->load(self::RELATIONS)->loadCount('replies'));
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
