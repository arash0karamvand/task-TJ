<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ReportSummaryResource;
use App\Models\Report;
use App\Models\ReportSummary;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReportSummaryController extends Controller
{
    private const RELATIONS = [
        'manager:id,name,role',
        'reports.author.department:id,name,slug',
        'reports.task:id,title,deleted_at',
        'reports.manager:id,name,role',
        'reports.recipients.user:id,name,role',
    ];

    public function index(Request $request): AnonymousResourceCollection
    {
        $user = $request->user();
        abort_unless($user->isManager(), 403, 'فقط مدیران به خلاصهٔ گزارش‌ها دسترسی دارند.');

        $query = ReportSummary::query()
            ->with(self::RELATIONS)
            ->withCount('reports')
            ->latest();

        if (! $user->isOwner()) {
            $query->where('manager_id', $user->id);
        }

        return ReportSummaryResource::collection($query->get());
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorize('createSummary', ReportSummary::class);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'body' => ['required', 'string', 'max:20000'],
            'period_from' => ['nullable', 'date_format:Y-m-d'],
            'period_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:period_from'],
            'report_ids' => ['required', 'array', 'min:1'],
            'report_ids.*' => ['integer', 'distinct', 'exists:reports,id'],
        ]);

        $user = $request->user();
        $reports = Report::query()->whereIn('id', $data['report_ids'])->get();

        if ($reports->count() !== count($data['report_ids'])) {
            throw ValidationException::withMessages(['report_ids' => 'برخی از گزارش‌های انتخاب‌شده یافت نشدند.']);
        }

        foreach ($reports as $report) {
            $isRecipient = $report->recipients()->where('user_id', $user->id)->exists();

            if (! $isRecipient || $report->summary_id !== null) {
                throw ValidationException::withMessages([
                    'report_ids' => 'فقط گزارش‌های دریافتی و خلاصه‌نشدهٔ خود را می‌توانید در خلاصه قرار دهید.',
                ]);
            }
        }

        $summary = DB::transaction(function () use ($data, $user) {
            $summary = ReportSummary::create([
                'manager_id' => $user->id,
                'title' => trim($data['title']),
                'period_from' => $data['period_from'] ?? null,
                'period_to' => $data['period_to'] ?? null,
                'body' => trim($data['body']),
            ]);

            Report::query()->whereIn('id', $data['report_ids'])->update(['summary_id' => $summary->id]);

            return $summary;
        });

        return (new ReportSummaryResource($summary->load(self::RELATIONS)->loadCount('reports')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(ReportSummary $summary): ReportSummaryResource
    {
        $this->authorize('viewSummary', $summary);

        return new ReportSummaryResource($summary->load(self::RELATIONS)->loadCount('reports'));
    }
}
