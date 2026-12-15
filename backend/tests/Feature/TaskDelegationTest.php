<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TaskDelegationTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $manager;

    private User $expert;

    private User $colleague;

    private User $outsider;

    protected function setUp(): void
    {
        parent::setUp();

        $sales = Department::factory()->create(['slug' => 'sales']);
        $other = Department::factory()->create(['slug' => 'warehouse']);

        $this->owner = User::factory()->owner()->create();
        $this->manager = User::factory()->supervisor()->create([
            'department_id' => $sales->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->expert = User::factory()->employee()->create([
            'department_id' => $sales->id,
            'manager_id' => $this->manager->id,
        ]);
        $this->colleague = User::factory()->employee()->create([
            'department_id' => $sales->id,
            'manager_id' => $this->manager->id,
        ]);
        $this->outsider = User::factory()->employee()->create([
            'department_id' => $other->id,
            'manager_id' => $this->owner->id,
        ]);
    }

    private function task(array $attributes = []): Task
    {
        return Task::factory()->forAssignee($this->expert, $this->manager)->create($attributes);
    }

    public function test_delegation_soft_deletes_original_and_creates_active_task_for_target(): void
    {
        $task = $this->task(['title' => 'پیگیری سفارش ویژه']);

        Sanctum::actingAs($this->manager);

        $response = $this->postJson("/api/tasks/{$task->id}/delegate", [
            'delegate_to_id' => $this->colleague->id,
        ])->assertCreated();

        $newId = $response->json('data.id');
        $response->assertJsonPath('data.title', 'پیگیری سفارش ویژه')
            ->assertJsonPath('data.assignee_id', $this->colleague->id)
            ->assertJsonPath('data.delegated_from.id', $task->id);

        $this->assertSoftDeleted('tasks', ['id' => $task->id]);
        $this->assertDatabaseHas('tasks', [
            'id' => $task->id,
            'delegated_by_id' => $this->manager->id,
            'delegated_to_id' => $this->colleague->id,
            'delegated_from_task_id' => null,
        ]);

        $original = Task::withTrashed()->findOrFail($task->id);
        $this->assertNotNull($original->delegated_at);
        $this->assertSame($task->id, Task::findOrFail($newId)->delegated_from_task_id);

        // Delegated (soft-deleted) task disappears from regular lists
        $ids = collect($this->getJson('/api/tasks?per_page=200')->assertOk()->json('data'))->pluck('id');
        $this->assertFalse($ids->contains($task->id));
        $this->assertTrue($ids->contains($newId));

        // Delegator sees it in the delegated history with strike-through data
        $history = collect($this->getJson('/api/tasks/delegated')->assertOk()->json('data'));
        $row = $history->firstWhere('id', $task->id);
        $this->assertNotNull($row);
        $this->assertTrue($row['is_delegated']);
        $this->assertSame($this->colleague->id, $row['delegated_to']['id']);
        $this->assertSame($this->manager->id, $row['delegated_by']['id']);
    }

    public function test_only_owner_can_access_trash_and_restore_or_force_delete(): void
    {
        $task = $this->task();
        $task->delete();

        Sanctum::actingAs($this->manager);
        $this->getJson('/api/tasks/trash')->assertForbidden();
        $this->postJson("/api/tasks/{$task->id}/restore")->assertForbidden();
        $this->deleteJson("/api/tasks/{$task->id}/force")->assertForbidden();

        Sanctum::actingAs($this->owner);
        $trash = collect($this->getJson('/api/tasks/trash')->assertOk()->json('data'));
        $this->assertTrue($trash->pluck('id')->contains($task->id));
        $this->assertTrue($trash->firstWhere('id', $task->id)['trashed']);

        $this->postJson("/api/tasks/{$task->id}/restore")->assertOk();
        $this->assertDatabaseHas('tasks', ['id' => $task->id, 'deleted_at' => null]);
    }

    public function test_restoring_delegated_original_clears_delegation_markers(): void
    {
        $task = $this->task();

        Sanctum::actingAs($this->manager);
        $this->postJson("/api/tasks/{$task->id}/delegate", ['delegate_to_id' => $this->colleague->id])->assertCreated();

        Sanctum::actingAs($this->owner);
        $this->postJson("/api/tasks/{$task->id}/restore")
            ->assertOk()
            ->assertJsonPath('data.is_delegated', false)
            ->assertJsonPath('data.deleted_at', null);

        $original = Task::withTrashed()->findOrFail($task->id);
        $this->assertNull($original->deleted_at);
        $this->assertNull($original->delegated_at);
    }

    public function test_owner_can_force_delete_trashed_task(): void
    {
        $task = $this->task();
        $task->delete();

        Sanctum::actingAs($this->owner);
        $this->deleteJson("/api/tasks/{$task->id}/force")->assertNoContent();
        $this->assertDatabaseMissing('tasks', ['id' => $task->id]);
    }

    public function test_shared_user_can_view_comment_and_update_status_but_not_edit_or_delete(): void
    {
        $task = $this->task(['visibility' => Task::VISIBILITY_PRIVATE]);

        Sanctum::actingAs($this->manager);
        $this->postJson("/api/tasks/{$task->id}/share", ['user_ids' => [$this->colleague->id]])
            ->assertOk()
            ->assertJsonPath('data.shares.0.user.id', $this->colleague->id);

        Sanctum::actingAs($this->colleague);
        $ids = collect($this->getJson('/api/tasks?scope=shared')->assertOk()->json('data'))->pluck('id');
        $this->assertTrue($ids->contains($task->id));

        $this->getJson("/api/tasks/{$task->id}")->assertOk();
        $this->postJson("/api/tasks/{$task->id}/comments", ['body' => 'پیگیری شد'])->assertCreated();
        $this->patchJson("/api/tasks/{$task->id}/status", ['status' => Task::STATUS_IN_PROGRESS])->assertOk();
        $this->patchJson("/api/tasks/{$task->id}", ['title' => 'تغییر غیرمجاز'])->assertForbidden();
        $this->deleteJson("/api/tasks/{$task->id}")->assertForbidden();

        // Outsider still cannot see the task
        Sanctum::actingAs($this->outsider);
        $this->getJson("/api/tasks/{$task->id}")->assertForbidden();

        // Unshare removes access
        Sanctum::actingAs($this->manager);
        $this->deleteJson("/api/tasks/{$task->id}/share/{$this->colleague->id}")->assertNoContent();

        Sanctum::actingAs($this->colleague);
        $this->getJson("/api/tasks/{$task->id}")->assertForbidden();
    }

    public function test_delegating_to_same_assignee_or_owner_by_non_owner_is_rejected(): void
    {
        $task = $this->task();

        Sanctum::actingAs($this->manager);
        $this->postJson("/api/tasks/{$task->id}/delegate", ['delegate_to_id' => $this->expert->id])->assertStatus(422);
        $this->postJson("/api/tasks/{$task->id}/delegate", ['delegate_to_id' => $this->owner->id])->assertForbidden();
        $this->postJson("/api/tasks/{$task->id}/delegate", ['delegate_to_id' => $this->outsider->id])->assertForbidden();
    }
}
