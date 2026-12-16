<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TaskHierarchyTest extends TestCase
{
    use RefreshDatabase;

    private Department $sales;

    private Department $warehouse;

    private User $owner;

    private User $managerA;

    private User $managerB;

    private User $subManagerA;

    private User $employeeA1;

    private User $employeeA2;

    private User $employeeB1;

    protected function setUp(): void
    {
        parent::setUp();

        $this->sales = Department::factory()->create(['name' => 'فروش', 'slug' => 'sales']);
        $this->warehouse = Department::factory()->create(['name' => 'انبار', 'slug' => 'warehouse']);

        $this->owner = User::factory()->owner()->create();
        $this->managerA = User::factory()->supervisor()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->managerB = User::factory()->supervisor()->create([
            'department_id' => $this->warehouse->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->subManagerA = User::factory()->supervisor()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->managerA->id,
        ]);
        $this->employeeA1 = User::factory()->employee()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->managerA->id,
        ]);
        $this->employeeA2 = User::factory()->employee()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->subManagerA->id,
        ]);
        $this->employeeB1 = User::factory()->employee()->create([
            'department_id' => $this->warehouse->id,
            'manager_id' => $this->managerB->id,
        ]);
    }

    private function payload(User $assignee, array $overrides = []): array
    {
        return array_merge([
            'title' => 'تسک آزمایشی',
            'priority' => Task::PRIORITY_MEDIUM,
            'assignee_id' => $assignee->id,
        ], $overrides);
    }

    public function test_employee_can_only_create_tasks_for_self(): void
    {
        Sanctum::actingAs($this->employeeA1);

        $this->postJson('/api/tasks', $this->payload($this->employeeA1))->assertCreated();

        $this->postJson('/api/tasks', $this->payload($this->managerA))->assertForbidden();
        $this->postJson('/api/tasks', $this->payload($this->owner))->assertForbidden();
        $this->postJson('/api/tasks', $this->payload($this->employeeA2))->assertForbidden();
        $this->postJson('/api/tasks', $this->payload($this->employeeB1))->assertForbidden();
    }

    public function test_manager_can_assign_to_self_and_strict_subordinates_only(): void
    {
        Sanctum::actingAs($this->managerA);

        $this->postJson('/api/tasks', $this->payload($this->managerA))->assertCreated();
        $this->postJson('/api/tasks', $this->payload($this->employeeA1))->assertCreated();
        $this->postJson('/api/tasks', $this->payload($this->employeeA2))->assertCreated();

        // Higher-up, same-level managers, and other branches are forbidden.
        $this->postJson('/api/tasks', $this->payload($this->owner))->assertForbidden();
        $this->postJson('/api/tasks', $this->payload($this->managerB))->assertForbidden();
        $this->postJson('/api/tasks', $this->payload($this->subManagerA))->assertForbidden();
        $this->postJson('/api/tasks', $this->payload($this->employeeB1))->assertForbidden();
    }

    public function test_owner_can_assign_to_anyone_active(): void
    {
        Sanctum::actingAs($this->owner);

        $this->postJson('/api/tasks', $this->payload($this->managerA))->assertCreated();
        $this->postJson('/api/tasks', $this->payload($this->employeeB1))->assertCreated();
        $this->postJson('/api/tasks', $this->payload($this->employeeA2))->assertCreated();

        $inactive = User::factory()->employee()->inactive()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->managerA->id,
        ]);
        $this->postJson('/api/tasks', $this->payload($inactive))->assertForbidden();
    }

    public function test_reassignment_and_delegation_follow_the_same_hierarchy_rules(): void
    {
        $task = Task::factory()->forAssignee($this->employeeA1, $this->managerA)->create();

        Sanctum::actingAs($this->managerA);
        $this->patchJson("/api/tasks/{$task->id}", ['assignee_id' => $this->employeeA2->id])
            ->assertOk()->assertJsonPath('data.assignee_id', $this->employeeA2->id);
        $this->patchJson("/api/tasks/{$task->id}", ['assignee_id' => $this->managerB->id])->assertForbidden();
        $this->patchJson("/api/tasks/{$task->id}", ['assignee_id' => $this->owner->id])->assertForbidden();

        $this->postJson("/api/tasks/{$task->id}/delegate", ['delegate_to_id' => $this->subManagerA->id])->assertForbidden();
        $this->postJson("/api/tasks/{$task->id}/delegate", ['delegate_to_id' => $this->owner->id])->assertForbidden();
        $this->postJson("/api/tasks/{$task->id}/delegate", ['delegate_to_id' => $this->employeeA1->id])->assertCreated();

        $personal = Task::factory()->forAssignee($this->employeeA1, $this->employeeA1)->create();
        Sanctum::actingAs($this->employeeA1);
        $this->postJson("/api/tasks/{$personal->id}/delegate", ['delegate_to_id' => $this->employeeA2->id])->assertForbidden();
        $this->postJson("/api/tasks/{$personal->id}/delegate", ['delegate_to_id' => $this->managerA->id])->assertForbidden();
    }

    public function test_assignable_users_endpoint_matches_hierarchy(): void
    {
        Sanctum::actingAs($this->employeeA1);
        $employeeIds = collect($this->getJson('/api/tasks/assignable-users')->assertOk()->json('data'))->pluck('id')->all();
        $this->assertSame([$this->employeeA1->id], $employeeIds);

        Sanctum::actingAs($this->managerA);
        $managerIds = collect($this->getJson('/api/tasks/assignable-users')->assertOk()->json('data'))->pluck('id')->all();
        $this->assertEqualsCanonicalizing(
            [$this->managerA->id, $this->employeeA1->id, $this->employeeA2->id],
            $managerIds
        );
        $this->assertNotContains($this->owner->id, $managerIds);
        $this->assertNotContains($this->subManagerA->id, $managerIds);
        $this->assertNotContains($this->managerB->id, $managerIds);
        $this->assertNotContains($this->employeeB1->id, $managerIds);

        Sanctum::actingAs($this->owner);
        $ownerIds = collect($this->getJson('/api/tasks/assignable-users')->assertOk()->json('data'))->pluck('id')->all();
        $this->assertContains($this->managerA->id, $ownerIds);
        $this->assertContains($this->employeeB1->id, $ownerIds);
        $this->assertContains($this->owner->id, $ownerIds);
    }
}
