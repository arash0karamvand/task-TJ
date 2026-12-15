<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaskAttachmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'task_id' => $this->task_id,
            'original_name' => $this->original_name,
            'mime_type' => $this->mime_type,
            'size' => $this->size,
            'human_size' => $this->humanSize(),
            'user' => $this->whenLoaded('user', fn () => new UserResource($this->user)),
            'can' => [
                'delete' => $request->user()?->can('delete', $this->resource) ?? false,
            ],
            'download_url' => route('attachments.download', ['attachment' => $this->id]),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
