<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Task\StoreAttachmentRequest;
use App\Http\Resources\TaskAttachmentResource;
use App\Models\Task;
use App\Models\TaskAttachment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class TaskAttachmentController extends Controller
{
    public function index(Request $request, Task $task): AnonymousResourceCollection
    {
        $this->authorize('view', $task);

        return TaskAttachmentResource::collection(
            $task->attachments()->with('user:id,name,role,job_title,department_id')->latest()->get()
        );
    }

    public function store(StoreAttachmentRequest $request, Task $task): JsonResponse
    {
        $this->authorize('create', [TaskAttachment::class, $task]);

        $file = $request->file('file');
        $extension = $file->getClientOriginalExtension() ?: 'bin';
        $path = $file->storeAs(
            "attachments/{$task->id}",
            Str::uuid()->toString() . '.' . $extension,
            'local'
        );

        $attachment = $task->attachments()->create([
            'user_id' => $request->user()->id,
            'original_name' => $file->getClientOriginalName(),
            'path' => $path,
            'mime_type' => $file->getClientMimeType() ?: 'application/octet-stream',
            'size' => $file->getSize(),
        ]);

        return (new TaskAttachmentResource($attachment->load('user')))
            ->response()
            ->setStatusCode(201);
    }

    public function download(Request $request, TaskAttachment $attachment)
    {
        $this->authorize('view', $attachment);

        abort_unless(Storage::disk('local')->exists($attachment->path), 404, 'فایل یافت نشد.');

        return Storage::disk('local')->download($attachment->path, $attachment->original_name);
    }

    public function destroy(Request $request, TaskAttachment $attachment): JsonResponse
    {
        $this->authorize('delete', $attachment);

        Storage::disk('local')->delete($attachment->path);
        $attachment->delete();

        return response()->json(null, 204);
    }
}
