<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ReportRecipient;
use App\Models\TicketRecipient;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $items = [];

        if ($user->canSeeSection('tickets')) {
            $ticketRows = TicketRecipient::query()
                ->where('user_id', $user->id)
                ->whereNull('read_at')
                ->with(['ticket.creator:id,name'])
                ->latest()
                ->limit(10)
                ->get();

            foreach ($ticketRows as $row) {
                if (! $row->ticket) {
                    continue;
                }

                $items[] = [
                    'type' => 'ticket',
                    'id' => $row->ticket->id,
                    'title' => $row->ticket->subject,
                    'subtitle' => 'تیکت از '.($row->ticket->creator?->name ?? 'کاربر'),
                    'url' => '/tickets',
                    'created_at' => $row->ticket->created_at?->toIso8601String(),
                ];
            }
        }

        if ($user->canSeeSection('reports')) {
            $reportRows = ReportRecipient::query()
                ->where('user_id', $user->id)
                ->whereNull('read_at')
                ->with(['report.author:id,name'])
                ->latest()
                ->limit(10)
                ->get();

            foreach ($reportRows as $row) {
                if (! $row->report) {
                    continue;
                }

                $items[] = [
                    'type' => 'report',
                    'id' => $row->report->id,
                    'title' => $row->report->title,
                    'subtitle' => 'گزارش از '.($row->report->author?->name ?? 'کاربر'),
                    'url' => '/reports?box=inbox',
                    'created_at' => $row->report->created_at?->toIso8601String(),
                ];
            }
        }

        usort($items, fn (array $a, array $b) => strcmp((string) $b['created_at'], (string) $a['created_at']));
        $items = array_slice($items, 0, 15);

        return response()->json([
            'data' => [
                'count' => count($items),
                'items' => $items,
            ],
        ]);
    }
}
