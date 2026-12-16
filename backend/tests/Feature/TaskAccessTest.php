<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TaskAccessTest extends TestCase
{
    use RefreshDatabase;

    private Department $salesDepartment;

    private Department $warehouseDepartment;

    private User $owner;

    private User $supervisor;

    private User $salesEmployee;

    private User $salesColleague;

    private User $warehouseEmployee;

    protected function setUp(): void
    {
        parent::setUp();

        $this->salesDepartment = Department::factory()->create(['name' => 'فروش']);
        $this->warehouseDepartment = Department::factory()->create(['name' => 'انبار']);

        $this->owner = User::factory()->owner()->create([
            'department_id' => $this->salesDepartment->id,
        ]);

        $this->supervisor = User::factory()->supervisor()->create([
            'department_id' => $this->salesDepartment->id,
            'manager_id' => $this->owner->id,
        ]);

        $this->salesEmployee = User::factory()->employee()->create([
            'department_id' => $this->salesDepartment->id,
            'manager_id' => $this->supervisor->id,
        ]);

        $this->salesColleague = User::factory()->employee()->create([
            'department_id' => $this->salesDepartment->id,
            'manager_id' => $this->supervisor->id,
        ]);

        $this->warehouseEmployee = User::factory()->employee()->create([
            'department_id' => $this->warehouseDepartment->id,
            'manager_id' => $this->owner->id,
        ]);
    }

    private function makeTask(User $assignee, array $attributes = []): Task
    {
        return Task::factory()
            ->forAssignee($assignee, $this->supervisor)
            ->create($attributes);
    }

    public function test_employee_sees_own_and_department_tasks_but_not_private_or_other_departments(): void
    {
        $own = $this->makeTask($this->salesEmployee);
        $departmentTask = $this->makeTask($this->salesColleague);
        $privateTask = $this->makeTask($this->salesColleague, ['visibility' => Task::VISIBILITY_PRIVATE]);
        $warehouseTask = $this->makeTask($this->warehouseEmployee);

        Sanctum::actingAs($this->salesEmployee);

        $response = $this->getJson('/api/tasks?per_page=200')->assertOk();

        $ids = collect($response->json('data'))->pluck('id');

        $this->assertTrue($ids->contains($own->id));
        $this->assertTrue($ids->contains($departmentTask->id));
        $this->assertFalse($ids->contains($privateTask->id));
        $this->assertFalse($ids->contains($warehouseTask->id));
    }

    public function test_employee_cannot_view_private_task_detail(): void
    {
        $privateTask = $this->makeTask($this->salesColleague, ['visibility' => Task::VISIBILITY_PRIVATE]);

        Sanctum::actingAs($this->salesEmployee);

        $this->getJson("/api/tasks/{$privateTask->id}")->assertForbidden();
    }

    public function test_manager_sees_all_tasks(): void
    {
        $salesTask = $this->makeTask($this->salesEmployee);
        $warehouseTask = $this->makeTask($this->warehouseEmployee);

        Sanctum::actingAs($this->supervisor);

        $response = $this->getJson('/api/tasks?per_page=200')->assertOk();

        $ids = collect($response->json('data'))->pluck('id');

        $this->assertTrue($ids->contains($salesTask->id));
        $this->assertTrue($ids->contains($warehouseTask->id));
    }

    public function test_employee_cannot_create_task_for_someone_else(): void
    {
        Sanctum::actingAs($this->salesEmployee);

        $this->postJson('/api/tasks', [
            'title' => 'تسک غیرمجاز',
            'priority' => Task::PRIORITY_HIGH,
            'assignee_id' => $this->warehouseEmployee->id,
        ])->assertForbidden();
    }

    public function test_employee_can_create_a_personal_task(): void
    {
        Sanctum::actingAs($this->salesEmployee);

        $this->postJson('/api/tasks', [
            'title' => 'تماس با مشتریان',
            'priority' => Task::PRIORITY_MEDIUM,
            'assignee_id' => $this->salesEmployee->id,
        ])->assertCreated()
            ->assertJsonPath('data.assignee_id', $this->salesEmployee->id);

        $this->assertDatabaseHas('tasks', [
            'title' => 'تماس با مشتریان',
            'assignee_id' => $this->salesEmployee->id,
            'creator_id' => $this->salesEmployee->id,
            'visibility' => Task::VISIBILITY_DEPARTMENT,
        ]);
    }

    public function test_employee_cannot_make_a_task_private(): void
    {
        Sanctum::actingAs($this->salesEmployee);

        $this->postJson('/api/tasks', [
            'title' => 'تسک شخصی',
            'priority' => Task::PRIORITY_LOW,
            'assignee_id' => $this->salesEmployee->id,
            'visibility' => Task::VISIBILITY_PRIVATE,
        ])->assertCreated();

        $this->assertDatabaseHas('tasks', [
            'title' => 'تسک شخصی',
            'visibility' => Task::VISIBILITY_DEPARTMENT,
        ]);
    }

    public function test_supervisor_can_assign_task_to_employee_but_not_to_owner(): void
    {
        Sanctum::actingAs($this->supervisor);

        $this->postJson('/api/tasks', [
            'title' => 'تسک برای کارمند',
            'priority' => Task::PRIORITY_HIGH,
            'assignee_id' => $this->salesEmployee->id,
        ])->assertCreated();

        $this->postJson('/api/tasks', [
            'title' => 'تسک برای مدیر مجموعه',
            'priority' => Task::PRIORITY_HIGH,
            'assignee_id' => $this->owner->id,
        ])->assertForbidden();
    }

    public function test_supervisor_can_mark_task_private(): void
    {
        Sanctum::actingAs($this->supervisor);

        $this->postJson('/api/tasks', [
            'title' => 'تسک محرمانه',
            'priority' => Task::PRIORITY_HIGH,
            'assignee_id' => $this->salesEmployee->id,
            'visibility' => Task::VISIBILITY_PRIVATE,
        ])->assertCreated();

        $this->assertDatabaseHas('tasks', [
            'title' => 'تسک محرمانه',
            'visibility' => Task::VISIBILITY_PRIVATE,
        ]);
    }

    public function test_assignee_can_update_status_and_completion_is_recorded(): void
    {
        $task = $this->makeTask($this->salesEmployee);

        Sanctum::actingAs($this->salesEmployee);

        $this->patchJson("/api/tasks/{$task->id}/status", ['status' => Task::STATUS_DONE])
            ->assertOk()
            ->assertJsonPath('data.status', Task::STATUS_DONE);

        $task->refresh();

        $this->assertSame(Task::STATUS_DONE, $task->status);
        $this->assertNotNull($task->completed_at);
    }

    public function test_unrelated_employee_cannot_update_status(): void
    {
        $task = $this->makeTask($this->salesEmployee);

        Sanctum::actingAs($this->warehouseEmployee);

        $this->patchJson("/api/tasks/{$task->id}/status", ['status' => Task::STATUS_DONE])
            ->assertForbidden();
    }

    public function test_only_creator_or_owner_can_delete_task(): void
    {
        $task = $this->makeTask($this->salesEmployee);

        Sanctum::actingAs($this->salesEmployee);
        $this->deleteJson("/api/tasks/{$task->id}")->assertForbidden();

        Sanctum::actingAs($this->supervisor);
        $this->deleteJson("/api/tasks/{$task->id}")->assertNoContent();

        $this->assertSoftDeleted('tasks', ['id' => $task->id]);
    }

    public function test_owner_can_delete_any_task(): void
    {
        $task = $this->makeTask($this->salesEmployee);

        Sanctum::actingAs($this->owner);

        $this->deleteJson("/api/tasks/{$task->id}")->assertNoContent();
    }
}
