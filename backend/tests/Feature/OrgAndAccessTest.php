<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OrgAndAccessTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $salesManager;

    private User $salesExpert;

    private User $onlineAdmin;

    private Department $sales;

    private Department $online;

    private Department $warehouse;

    protected function setUp(): void
    {
        parent::setUp();

        $management = Department::factory()->create(['name' => 'مدیریت', 'slug' => 'management']);
        $this->sales = Department::factory()->create(['name' => 'فروش حضوری', 'slug' => 'sales']);
        $this->online = Department::factory()->create(['name' => 'فروش آنلاین', 'slug' => 'online-sales']);
        $crm = Department::factory()->create(['name' => 'CRM', 'slug' => 'crm']);
        $this->warehouse = Department::factory()->create(['name' => 'انبار', 'slug' => 'warehouse']);
        $accounting = Department::factory()->create(['name' => 'حسابداری', 'slug' => 'accounting']);

        $this->owner = User::factory()->owner()->create(['department_id' => $management->id]);
        $this->salesManager = User::factory()->supervisor()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->salesExpert = User::factory()->employee()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->salesManager->id,
        ]);
        $this->onlineAdmin = User::factory()->employee()->create([
            'department_id' => $this->online->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->crmExpert = User::factory()->employee()->create([
            'department_id' => $crm->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->warehouseKeeper = User::factory()->employee()->create([
            'department_id' => $this->warehouse->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->accountant = User::factory()->employee()->create([
            'department_id' => $accounting->id,
            'manager_id' => $this->owner->id,
        ]);
    }

    private User $crmExpert;

    private User $warehouseKeeper;

    private User $accountant;

    public function test_owner_can_create_user_with_manager_and_section_access(): void
    {
        Sanctum::actingAs($this->owner);

        $response = $this->postJson('/api/users', [
            'name' => 'کارشناس تازه',
            'email' => 'fresh@example.com',
            'password' => 'password123',
            'role' => User::ROLE_EMPLOYEE,
            'department_id' => $this->sales->id,
            'manager_id' => $this->salesManager->id,
            'section_access' => ['dashboard', 'tasks', 'users'],
        ])->assertCreated();

        $response->assertJsonPath('data.manager_id', $this->salesManager->id);
        $this->assertEqualsCanonicalizing(['dashboard', 'tasks'], $response->json('data.sections'));

        $fresh = User::where('email', 'fresh@example.com')->firstOrFail();
        $this->assertSame($this->salesManager->id, $fresh->manager_id);
        $this->assertTrue($fresh->canSeeSection('tasks'));
        $this->assertFalse($fresh->canSeeSection('calendar'));
        $this->assertFalse($fresh->canSeeSection('users'));
    }

    public function test_closed_sections_are_blocked_by_api_middleware(): void
    {
        $this->salesExpert->update(['section_access' => ['tasks']]);

        Sanctum::actingAs($this->salesExpert);

        $this->getJson('/api/dashboard')->assertForbidden();
        $this->getJson('/api/tasks/calendar')->assertForbidden();
        $this->getJson('/api/org')->assertForbidden();
        $this->getJson('/api/reports')->assertForbidden();
        $this->getJson('/api/tickets')->assertForbidden();
        $this->getJson('/api/tasks')->assertOk();
        $this->getJson('/api/auth/me')->assertOk()->assertJsonPath('data.sections', ['tasks']);
        $this->getJson('/api/departments')->assertOk();
        $this->getJson('/api/users/options')->assertOk();
    }

    public function test_owner_always_has_every_section(): void
    {
        $this->owner->update(['section_access' => []]);

        Sanctum::actingAs($this->owner);

        $this->getJson('/api/dashboard')->assertOk();
        $this->getJson('/api/users')->assertOk();
        $this->getJson('/api/auth/me')->assertOk();

        $this->assertSame(User::SECTIONS, $this->owner->fresh()->sections());
    }

    public function test_every_role_can_access_tickets_and_accountant_can_create_them(): void
    {
        $this->assertTrue($this->accountant->canSeeSection('tickets'));
        $this->assertTrue($this->salesExpert->canSeeSection('tickets'));
        $this->assertTrue($this->accountant->canCreateTickets());
        $this->assertFalse($this->salesExpert->canCreateTickets());
        $this->assertTrue($this->salesExpert->canSeeSection('reports'));
        $this->assertFalse($this->salesExpert->canSeeSection('people'));
        $this->assertTrue($this->salesManager->canSeeSection('people'));
        $this->assertTrue($this->salesManager->canSeeSection('tickets'));
    }

    public function test_org_endpoint_returns_manager_tree(): void
    {
        Sanctum::actingAs($this->owner);

        $response = $this->getJson('/api/org')->assertOk();

        $response->assertJsonPath('data.tree.user.id', $this->owner->id);
        $children = collect($response->json('data.tree.children'));
        $managerNode = $children->firstWhere('user.id', $this->salesManager->id);

        $this->assertNotNull($managerNode);
        $this->assertSame($this->salesExpert->id, $managerNode['children'][0]['user']['id']);
        $this->assertTrue($children->contains('user.id', $this->onlineAdmin->id));
        $this->assertTrue($children->contains('user.id', $this->crmExpert->id));
        $this->assertTrue($children->contains('user.id', $this->warehouseKeeper->id));
        $this->assertTrue($children->contains('user.id', $this->accountant->id));
        $this->assertFalse($children->contains('user.id', $this->salesExpert->id));
    }

    public function test_supervisor_only_sees_tasks_of_own_branch(): void
    {
        $branchTask = Task::factory()->forAssignee($this->salesExpert, $this->owner)->create();
        $otherTask = Task::factory()->forAssignee($this->warehouseKeeper, $this->owner)->create();

        Sanctum::actingAs($this->salesManager);

        $ids = collect($this->getJson('/api/tasks?per_page=200')->assertOk()->json('data'))->pluck('id');

        $this->assertTrue($ids->contains($branchTask->id));
        $this->assertFalse($ids->contains($otherTask->id));
        $this->getJson("/api/tasks/{$otherTask->id}")->assertForbidden();

        // assigning outside the branch is rejected
        $this->postJson('/api/tasks', [
            'title' => 'خارج از شاخه',
            'priority' => Task::PRIORITY_HIGH,
            'assignee_id' => $this->warehouseKeeper->id,
        ])->assertForbidden();
    }

    public function test_crm_expert_sees_non_private_tasks_of_both_sales_channels_only(): void
    {
        $offlineTask = Task::factory()->forAssignee($this->salesExpert, $this->owner)->create();
        $onlineTask = Task::factory()->forAssignee($this->onlineAdmin, $this->owner)->create();
        $onlinePrivate = Task::factory()->forAssignee($this->onlineAdmin, $this->owner)->private()->create();
        $warehouseTask = Task::factory()->forAssignee($this->warehouseKeeper, $this->owner)->create();

        Sanctum::actingAs($this->crmExpert);

        $ids = collect($this->getJson('/api/tasks?per_page=200')->assertOk()->json('data'))->pluck('id');

        $this->assertTrue($ids->contains($offlineTask->id));
        $this->assertTrue($ids->contains($onlineTask->id));
        $this->assertFalse($ids->contains($onlinePrivate->id));
        $this->assertFalse($ids->contains($warehouseTask->id));
        $this->getJson("/api/tasks/{$onlinePrivate->id}")->assertForbidden();
    }

    public function test_direct_report_permission_is_granted_by_manager_and_audited(): void
    {
        Sanctum::actingAs($this->salesManager);

        $this->patchJson("/api/users/{$this->salesExpert->id}/direct-report", [
            'enabled' => true,
            'note' => 'برای پیگیری سفارش ویژه',
        ])->assertOk()
            ->assertJsonPath('data.user.can_report_direct', true)
            ->assertJsonPath('data.direct_permission_logs.0.action', 'granted')
            ->assertJsonPath('data.direct_permission_logs.0.granted_by.id', $this->salesManager->id);

        $this->assertDatabaseHas('direct_report_grants', [
            'user_id' => $this->salesExpert->id,
            'granted_by_id' => $this->salesManager->id,
            'action' => 'granted',
        ]);

        // A manager cannot grant to someone outside their branch
        $this->patchJson("/api/users/{$this->warehouseKeeper->id}/direct-report", ['enabled' => true])
            ->assertForbidden();

        Sanctum::actingAs($this->owner);
        $this->patchJson("/api/users/{$this->salesExpert->id}/direct-report", ['enabled' => false])
            ->assertOk()
            ->assertJsonPath('data.user.can_report_direct', false)
            ->assertJsonPath('data.direct_permission_logs.0.action', 'revoked')
            ->assertJsonPath('data.direct_permission_logs.0.granted_by.id', $this->owner->id);

        $this->assertDatabaseHas('direct_report_grants', [
            'user_id' => $this->salesExpert->id,
            'granted_by_id' => $this->owner->id,
            'action' => 'revoked',
        ]);
    }
}
