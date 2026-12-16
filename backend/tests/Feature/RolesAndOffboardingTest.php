<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Report;
use App\Models\Role;
use App\Models\Task;
use App\Models\TaskHistory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RolesAndOffboardingTest extends TestCase
{
    use RefreshDatabase;

    private Department $management;

    private Department $sales;

    private Department $warehouse;

    private User $owner;

    private User $manager;

    private User $expert;

    protected function setUp(): void
    {
        parent::setUp();

        $this->management = Department::factory()->create(['name' => 'مدیریت', 'slug' => 'management']);
        $this->sales = Department::factory()->create(['name' => 'فروش حضوری', 'slug' => 'sales']);
        $this->warehouse = Department::factory()->create(['name' => 'فروش آنلاین', 'slug' => 'online-sales']);

        $this->owner = User::factory()->owner()->create(['department_id' => $this->management->id]);
        $this->manager = User::factory()->supervisor()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->expert = User::factory()->employee()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->manager->id,
        ]);
    }

    private function roleId(string $slug): int
    {
        return (int) Role::query()->where('slug', $slug)->value('id');
    }

    public function test_owner_can_create_custom_role_and_assign_multiple_roles_to_a_user(): void
    {
        Sanctum::actingAs($this->owner);

        $custom = $this->postJson('/api/roles', [
            'name' => 'پشتیبان فروش',
            'description' => 'نقش سفارشی',
            'is_manager' => false,
            'can_create_tickets' => false,
            'permissions' => ['dashboard', 'tasks', 'reports', 'users', 'people'],
        ])->assertCreated()
            ->assertJsonPath('data.name', 'پشتیبان فروش')
            ->assertJsonPath('data.is_manager', false)
            ->assertJsonPath('data.is_system', false);

        // users is exclusive to owner; people requires a manager-level role
        $this->assertEqualsCanonicalizing(['dashboard', 'tasks', 'reports'], $custom->json('data.permissions'));

        $employeeId = $this->roleId(Role::EMPLOYEE_SLUG);
        $accountantId = $this->roleId(Role::ACCOUNTANT_SLUG);

        $response = $this->postJson('/api/users', [
            'name' => 'کاربر چندنقشی',
            'email' => 'multi@example.com',
            'password' => 'password123',
            'role_ids' => [$employeeId, $accountantId, $custom->json('data.id')],
            'department_id' => $this->sales->id,
            'manager_id' => $this->manager->id,
        ])->assertCreated();

        $user = User::where('email', 'multi@example.com')->firstOrFail();

        $this->assertCount(3, $user->roles);
        $this->assertTrue($response->json('data.can_create_tickets'));
        $this->assertEqualsCanonicalizing(
            ['dashboard', 'tasks', 'calendar', 'daily_tasks', 'org', 'reports', 'tickets'],
            $response->json('data.sections'),
        );
        $this->assertSame(User::ROLE_EMPLOYEE, $response->json('data.role'));

        // Manager-level custom role promotes legacy role to supervisor
        $managerResponse = $this->postJson('/api/users', [
            'name' => 'مدیر سفارشی',
            'email' => 'custom-manager@example.com',
            'password' => 'password123',
            'role_ids' => [$employeeId, $custom->json('data.id')],
            'department_id' => $this->sales->id,
        ])->assertCreated();

        $this->assertSame(User::ROLE_EMPLOYEE, $managerResponse->json('data.role'));

        $managerCustom = $this->postJson('/api/roles', [
            'name' => 'سرپرست محتوا',
            'is_manager' => true,
            'permissions' => ['dashboard', 'tasks', 'people', 'reports', 'tickets'],
        ])->assertCreated();

        $supervisorResponse = $this->postJson('/api/users', [
            'name' => 'سرپرست تازه',
            'email' => 'lead@example.com',
            'password' => 'password123',
            'role_ids' => [$employeeId, $managerCustom->json('data.id')],
            'department_id' => $this->sales->id,
        ])->assertCreated();

        $this->assertSame(User::ROLE_SUPERVISOR, $supervisorResponse->json('data.role'));
        $this->assertSame($this->owner->id, $supervisorResponse->json('data.manager_id'));
    }

    public function test_role_management_is_owner_only_and_system_roles_are_protected(): void
    {
        Sanctum::actingAs($this->manager);
        $this->getJson('/api/roles')->assertForbidden();

        Sanctum::actingAs($this->owner);
        $roles = collect($this->getJson('/api/roles')->assertOk()->json('data'));
        $this->assertTrue($roles->pluck('slug')->contains('owner'));
        $this->assertTrue($roles->pluck('slug')->contains('manager'));
        $this->assertTrue($roles->pluck('slug')->contains('accountant'));

        $ownerRole = Role::where('slug', 'owner')->firstOrFail();
        $managerRole = Role::where('slug', 'manager')->firstOrFail();

        $this->patchJson("/api/roles/{$ownerRole->id}", ['name' => 'تغییر'])->assertForbidden();
        $this->deleteJson("/api/roles/{$ownerRole->id}")->assertForbidden();
        $this->deleteJson("/api/roles/{$managerRole->id}")->assertForbidden();

        $custom = $this->postJson('/api/roles', [
            'name' => 'نقش موقت',
            'is_manager' => false,
            'permissions' => ['dashboard'],
        ])->assertCreated();

        $employeeId = $this->roleId(Role::EMPLOYEE_SLUG);
        $this->patchJson("/api/users/{$this->expert->id}", [
            'role_ids' => [$employeeId, $custom->json('data.id')],
        ])->assertOk();

        // Assigned custom role cannot be deleted until detached
        $this->deleteJson("/api/roles/{$custom->json('data.id')}")->assertStatus(422);

        $this->patchJson("/api/users/{$this->expert->id}", ['role_ids' => [$employeeId]])->assertOk();
        $this->deleteJson("/api/roles/{$custom->json('data.id')}")->assertNoContent();
    }

    public function test_removing_a_role_keeps_reports_summaries_and_archive(): void
    {
        Sanctum::actingAs($this->expert);
        $reportId = $this->postJson('/api/reports', [
            'title' => 'گزارش پیش از تغییر نقش',
            'body' => 'متن گزارش',
            'route' => Report::ROUTE_MANAGER,
        ])->assertCreated()->json('data.id');

        Sanctum::actingAs($this->manager);
        $summaryId = $this->postJson('/api/reports/summaries', [
            'title' => 'خلاصه پیش از تغییر نقش',
            'body' => 'جمع‌بندی',
            'report_ids' => [$reportId],
        ])->assertCreated()->json('data.id');

        // Remove manager role from the manager and accountant role from an accountant
        Sanctum::actingAs($this->owner);
        $employeeId = $this->roleId(Role::EMPLOYEE_SLUG);
        $this->patchJson("/api/users/{$this->manager->id}", ['role_ids' => [$employeeId]])
            ->assertOk()
            ->assertJsonPath('data.role', User::ROLE_EMPLOYEE);

        $this->assertDatabaseHas('reports', ['id' => $reportId, 'author_id' => $this->expert->id]);
        $this->assertDatabaseHas('report_summaries', ['id' => $summaryId, 'manager_id' => $this->manager->id]);

        // Former manager keeps report access (recipient/author) and can view own summary, but cannot create new summaries
        $formerManager = $this->manager->fresh();
        Sanctum::actingAs($formerManager);
        $this->getJson("/api/reports/{$reportId}")->assertOk();
        $this->getJson("/api/reports/summaries/{$summaryId}")->assertOk();
        $this->postJson('/api/reports/summaries', [
            'title' => 'نامعتبر',
            'body' => 'نامعتبر',
            'report_ids' => [$reportId],
        ])->assertForbidden();

        // Owner still sees the summary and all archive data
        Sanctum::actingAs($this->owner);
        $this->getJson("/api/reports/summaries/{$summaryId}")->assertOk();
        $archive = $this->getJson("/api/users/{$this->manager->id}/archive")->assertOk();
        $archive->assertJsonPath('data.counts.reports', 0)
            ->assertJsonPath('data.counts.summaries', 1);

        $expertArchive = $this->getJson("/api/users/{$this->expert->id}/archive")->assertOk();
        $expertArchive->assertJsonPath('data.counts.reports', 1)
            ->assertJsonPath('data.reports.0.id', $reportId);
    }

    public function test_removing_accountant_role_keeps_reports_but_revokes_ticket_creation(): void
    {
        $accounting = Department::factory()->create(['name' => 'حسابداری', 'slug' => 'accounting']);
        $accountant = User::factory()->employee()->create([
            'department_id' => $accounting->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->assertTrue($accountant->fresh()->canCreateTickets());

        Sanctum::actingAs($accountant);
        $reportId = $this->postJson('/api/reports', [
            'title' => 'گزارش مالی',
            'body' => 'ترازنامه',
            'route' => Report::ROUTE_CEO_ONLY,
        ])->assertCreated()->json('data.id');

        Sanctum::actingAs($this->owner);
        $this->patchJson("/api/users/{$accountant->id}", [
            'role_ids' => [$this->roleId(Role::EMPLOYEE_SLUG)],
        ])->assertOk()->assertJsonPath('data.can_create_tickets', true);

        $accountant->refresh();
        $this->assertTrue($accountant->canCreateTickets());
        $this->assertDatabaseHas('reports', ['id' => $reportId, 'author_id' => $accountant->id]);

        $archive = $this->getJson("/api/users/{$accountant->id}/archive")->assertOk();
        $archive->assertJsonPath('data.counts.reports', 1);
    }

    public function test_offboarding_requires_successor_for_open_tasks_and_logs_handover(): void
    {
        $openTodo = Task::factory()->forAssignee($this->expert, $this->manager)->create(['status' => Task::STATUS_TODO, 'title' => 'کار باز اول']);
        $openProgress = Task::factory()->forAssignee($this->expert, $this->manager)->create(['status' => Task::STATUS_IN_PROGRESS, 'title' => 'کار باز دوم']);
        $done = Task::factory()->forAssignee($this->expert, $this->manager)->create(['status' => Task::STATUS_DONE, 'title' => 'کار تمام‌شده']);

        Sanctum::actingAs($this->manager);
        $this->postJson("/api/users/{$this->expert->id}/offboard", ['reassign_to_id' => $this->owner->id])->assertForbidden();

        Sanctum::actingAs($this->owner);

        // Open tasks exist -> a successor is required
        $this->postJson("/api/users/{$this->expert->id}/offboard", ['note' => 'خروج بدون جانشین'])->assertStatus(422);

        $response = $this->postJson("/api/users/{$this->expert->id}/offboard", [
            'reassign_to_id' => $this->manager->id,
            'note' => 'انتقال به مدیر فروش',
        ])->assertOk()
            ->assertJsonPath('data.reassigned_tasks', 2)
            ->assertJsonPath('data.user.is_offboarded', true)
            ->assertJsonPath('data.user.is_active', false);

    }

    public function test_offboarding_moves_open_tasks_keeps_archive_and_blocks_login_until_restored(): void
    {
        $openTodo = Task::factory()->forAssignee($this->expert, $this->manager)->create(['status' => Task::STATUS_TODO, 'title' => 'کار باز اول']);
        $openProgress = Task::factory()->forAssignee($this->expert, $this->manager)->create(['status' => Task::STATUS_IN_PROGRESS, 'title' => 'کار باز دوم']);
        $done = Task::factory()->forAssignee($this->expert, $this->manager)->create(['status' => Task::STATUS_DONE, 'title' => 'کار تمام‌شده']);

        Sanctum::actingAs($this->expert);
        $reportId = $this->postJson('/api/reports', [
            'title' => 'گزارش کارمند',
            'body' => 'متن گزارش',
            'route' => Report::ROUTE_MANAGER,
        ])->assertCreated()->json('data.id');

        Sanctum::actingAs($this->owner);
        $this->postJson("/api/users/{$this->expert->id}/offboard", [
            'reassign_to_id' => $this->manager->id,
            'note' => 'جابه‌جایی نیرو',
        ])->assertOk()
            ->assertJsonPath('data.reassigned_tasks', 2);

        $expert = $this->expert->fresh();
        $this->assertFalse($expert->is_active);
        $this->assertNotNull($expert->left_at);
        $this->assertSame($this->owner->id, $expert->offboarded_by_id);
        $this->assertSame('جابه‌جایی نیرو', $expert->offboard_note);

        // Open tasks are reassigned to the successor with history; completed task stays archived
        $this->assertSame($this->manager->id, $openTodo->fresh()->assignee_id);
        $this->assertSame($this->manager->id, $openProgress->fresh()->assignee_id);
        $this->assertSame($this->expert->id, $done->fresh()->assignee_id);
        $this->assertSame($this->manager->id, $openTodo->fresh()->department_id);

        $this->assertDatabaseHas('task_histories', [
            'task_id' => $openTodo->id,
            'action' => TaskHistory::ACTION_REASSIGNED_ON_OFFBOARD,
            'from_user_id' => $this->expert->id,
            'to_user_id' => $this->manager->id,
            'performed_by_id' => $this->owner->id,
        ]);

        // Offboarded list: owner sees all; manager sees former subordinate; expert no longer
        $offboarded = collect($this->getJson('/api/users/offboarded')->assertOk()->json('data'));
        $this->assertTrue($offboarded->pluck('id')->contains($this->expert->id));
        $this->assertNotNull($offboarded->firstWhere('id', $this->expert->id)['left_at']);

        Sanctum::actingAs($this->manager);
        $managerList = collect($this->getJson('/api/users/offboarded')->assertOk()->json('data'));
        $this->assertTrue($managerList->pluck('id')->contains($this->expert->id));

        // Manager can view archive of former subordinate
        $archive = $this->getJson("/api/users/{$this->expert->id}/archive")->assertOk();
        $archive->assertJsonPath('data.counts.completed_tasks', 1)
            ->assertJsonPath('data.completed_tasks.0.id', $done->id)
            ->assertJsonPath('data.counts.reports', 1)
            ->assertJsonPath('data.reports.0.id', $reportId)
            ->assertJsonPath('data.counts.handovers', 2)
            ->assertJsonPath('data.counts.open_tasks', 0);

        // An unrelated manager cannot view the archive
        $otherManager = User::factory()->supervisor()->create(['manager_id' => $this->owner->id]);
        Sanctum::actingAs($otherManager);
        $this->getJson("/api/users/{$this->expert->id}/archive")->assertForbidden();

        // Offboarded user cannot login and is not offered as an active option
        auth()->forgetGuards();
        $this->postJson('/api/auth/login', [
            'email' => $this->expert->email,
            'password' => 'password',
        ])->assertForbidden();

        Sanctum::actingAs($this->owner);
        $options = collect($this->getJson('/api/users/options')->assertOk()->json('data'));
        $this->assertFalse($options->pluck('id')->contains($this->expert->id));

        // Restoring via toggle-active clears offboarding markers
        Sanctum::actingAs($this->owner);
        $this->patchJson("/api/users/{$this->expert->id}/toggle-active")
            ->assertOk()
            ->assertJsonPath('data.is_active', true)
            ->assertJsonPath('data.is_offboarded', false);
    }

    public function test_roleless_user_manager_rolls_up_to_ceo_and_reports_directly(): void
    {
        $onlineAdmin = User::factory()->employee()->create([
            'department_id' => $this->warehouse->id,
            'manager_id' => null,
        ]);

        $this->assertSame($this->owner->id, $onlineAdmin->fresh()->effectiveManager()?->id);

        // If the assigned manager is offboarded, effective manager rolls up to the CEO
        $this->expert->update(['manager_id' => $this->manager->id]);
        $this->manager->update(['is_active' => false, 'left_at' => now()]);
        $this->assertSame($this->owner->id, $this->expert->fresh()->effectiveManager()?->id);

        Sanctum::actingAs($onlineAdmin);
        $this->postJson('/api/reports', [
            'title' => 'گزارش بخش آنلاین',
            'body' => 'متن',
            'route' => Report::ROUTE_MANAGER,
        ])->assertCreated()
            ->assertJsonPath('data.route', Report::ROUTE_CEO_ONLY)
            ->assertJsonPath('data.basis', Report::BASIS_STAFF)
            ->assertJsonCount(1, 'data.recipients')
            ->assertJsonPath('data.recipients.0.user_id', $this->owner->id);
    }
}
