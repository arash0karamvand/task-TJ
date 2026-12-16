<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Ticket;
use App\Models\TicketAttachment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class TicketAttachmentController extends Controller
{
    public function store(Request $request, Ticket $ticket): JsonResponse
    {
        $this->authorize('reply', $ticket);
        abort_if($ticket->status === Ticket::STATUS_CLOSED, 403, 'این تیکت بسته شده است و امکان افزودن پیوست ندارد.');

        $request->validate([
            'file' => ['required', 'file', 'max:10240'],
        ]);

        $file = $request->file('file');
        $extension = $file->getClientOriginalExtension() ?: 'bin';
        $path = $file->storeAs(
            "ticket-attachments/{$ticket->id}",
            Str::uuid()->toString().'.'.$extension,
            'local'
        );

        $attachment = TicketAttachment::create([
            'ticket_id' => $ticket->id,
            'ticket_reply_id' => null,
            'user_id' => $request->user()->id,
            'original_name' => $file->getClientOriginalName(),
            'path' => $path,
            'mime_type' => $file->getClientMimeType() ?: 'application/octet-stream',
            'size' => $file->getSize() ?: 0,
        ]);

        return response()->json([
            'data' => [
                'id' => $attachment->id,
                'ticket_id' => $attachment->ticket_id,
                'original_name' => $attachment->original_name,
                'mime_type' => $attachment->mime_type,
                'size' => $attachment->size,
            ],
        ], 201);
    }

    public function download(Request $request, TicketAttachment $attachment)
    {
        $ticket = $attachment->ticket;
        abort_unless($ticket, 404);
        $this->authorize('view', $ticket);

        abort_unless(Storage::disk('local')->exists($attachment->path), 404, 'فایل یافت نشد.');

        return Storage::disk('local')->download($attachment->path, $attachment->original_name);
    }

    public function destroy(Request $request, TicketAttachment $attachment): JsonResponse
    {
        $ticket = $attachment->ticket;
        abort_unless($ticket, 404);
        $this->authorize('view', $ticket);

        $user = $request->user();
        $canDelete = $user->isOwner()
            || (int) $attachment->user_id === (int) $user->id
            || (int) $ticket->creator_id === (int) $user->id;

        abort_unless($canDelete, 403, 'اجازهٔ حذف این پیوست را ندارید.');

        Storage::disk('local')->delete($attachment->path);
        $attachment->delete();

        return response()->json(null, 204);
    }
}
