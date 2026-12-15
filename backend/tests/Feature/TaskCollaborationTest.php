<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Task;
use App\Models\TaskAttachment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TaskCollaborationTest extends TestCase
{
    use RefreshDatabase;

    private Department $department;

    private User $supervisor;

    private User $employee;

    private User $outsider;

    private Task $task;

    protected function setUp(): void
    {
        parent::setUp();

        $this->department = Department::factory()->create();
        $otherDepartment = Department::factory()->create();

        $this->supervisor = User::factory()->supervisor()->create(['department_id' => $this->department->id]);
        $this->employee = User::factory()->employee()->create(['department_id' => $this->department->id]);
        $this->outsider = User::factory()->employee()->create(['department_id' => $otherDepartment->id]);

        $this->task = Task::factory()->forAssignee($this->employee, $this->supervisor)->create();
    }

    public function test_visible_task_can_receive_comments(): void
    {
        Sanctum::actingAs($this->employee);

        $this->postJson("/api/tasks/{$this->task->id}/comments", [
            'body' => 'در حال انجام است.',
        ])->assertCreated()
            ->assertJsonPath('data.body', 'در حال انجام است.');

        $this->getJson("/api/tasks/{$this->task->id}/comments")
            ->assertOk()
            ->assertJsonFragment(['body' => 'در حال انجام است.']);
    }

    public function test_outsider_cannot_comment_on_task(): void
    {
        Sanctum::actingAs($this->outsider);

        $this->postJson("/api/tasks/{$this->task->id}/comments", [
            'body' => 'دسترسی غیرمجاز',
        ])->assertForbidden();
    }

    public function test_comment_author_can_delete_own_comment(): void
    {
        $comment = $this->task->comments()->create([
            'user_id' => $this->employee->id,
            'body' => 'کامنت موقت',
        ]);

        Sanctum::actingAs($this->employee);

        $this->deleteJson("/api/comments/{$comment->id}")->assertNoContent();
        $this->assertDatabaseMissing('task_comments', ['id' => $comment->id]);
    }

    public function test_attachment_can_be_uploaded_and_downloaded(): void
    {
        Storage::fake('local');
        Sanctum::actingAs($this->employee);

        $file = UploadedFile::fake()->create('report.pdf', 120, 'application/pdf');

        $response = $this->post("/api/tasks/{$this->task->id}/attachments", [
            'file' => $file,
        ], ['Accept' => 'application/json']);

        $response->assertCreated();

        $attachment = TaskAttachment::query()->firstOrFail();

        Storage::disk('local')->assertExists($attachment->path);

        $this->get("/api/attachments/{$attachment->id}/download")
            ->assertOk()
            ->assertDownload('report.pdf');
    }

    public function test_attachment_download_requires_task_visibility(): void
    {
        Storage::fake('local');
        $attachment = $this->task->attachments()->create([
            'user_id' => $this->employee->id,
            'original_name' => 'secret.pdf',
            'path' => 'attachments/secret.pdf',
            'mime_type' => 'application/pdf',
            'size' => 1200,
        ]);

        Storage::disk('local')->put($attachment->path, 'secret');

        Sanctum::actingAs($this->outsider);

        $this->get("/api/attachments/{$attachment->id}/download")->assertForbidden();
    }

    public function test_invalid_file_type_is_rejected(): void
    {
        Storage::fake('local');
        Sanctum::actingAs($this->employee);

        $file = UploadedFile::fake()->create('script.exe', 10, 'application/octet-stream');

        $this->post("/api/tasks/{$this->task->id}/attachments", [
            'file' => $file,
        ], ['Accept' => 'application/json'])->assertStatus(422);
    }

    public function test_attachment_uploader_can_delete_file(): void
    {
        Storage::fake('local');
        $attachment = $this->task->attachments()->create([
            'user_id' => $this->employee->id,
            'original_name' => 'old.pdf',
            'path' => 'attachments/old.pdf',
            'mime_type' => 'application/pdf',
            'size' => 800,
        ]);

        Storage::disk('local')->put($attachment->path, 'file');

        Sanctum::actingAs($this->employee);

        $this->deleteJson("/api/attachments/{$attachment->id}")->assertNoContent();

        $this->assertDatabaseMissing('task_attachments', ['id' => $attachment->id]);
        Storage::disk('local')->assertMissing($attachment->path);
    }
}
