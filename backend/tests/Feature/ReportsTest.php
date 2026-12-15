<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Report;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ReportsTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $manager;

    private User $expert;

    private User $colleague;

    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();

        $management = Department::factory()->create(['slug' => 'management']);
        $sales = Department::factory()->create(['slug' => 'sales']);
        $online = Department::factory()->create(['slug' => 'online-admin']);

        $this->owner = User::factory()->owner()->create(['department_id' => $management->id]);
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
        $this->staff = User::factory()->employee()->create([
            'department_id' => $online->id,
            'manager_id' => $this->owner->id,
        ]);
    }

    public function test_mode_one_goes_to_manager_and_owner_sees_raw_report_only_through_summary(): void
    {
        Sanctum::actingAs($this->expert);

        $created = $this->postJson('/api/reports', [
            'title' => 'گزارش روزانه فروش',
            'body' => 'سه سفارش حضوری ثبت شد.',
            'route' => Report::ROUTE_MANAGER,
        ])->assertCreated()
            ->assertJsonPath('data.route', Report::ROUTE_MANAGER)
            ->assertJsonCount(1, 'data.recipients')
            ->assertJsonPath('data.recipients.0.user_id', $this->manager->id);

        $reportId = $created->json('data.id');

        // Manager receives it; owner does not before it is summarized
        Sanctum::actingAs($this->manager);
        $this->assertTrue(collect($this->getJson('/api/reports?box=inbox')->assertOk()->json('data'))->pluck('id')->contains($reportId));

        Sanctum::actingAs($this->owner);
        $this->assertFalse(collect($this->getJson('/api/reports?box=inbox')->assertOk()->json('data'))->pluck('id')->contains($reportId));
        $this->getJson("/api/reports/{$reportId}")->assertForbidden();

        // Another colleague is not a recipient
        Sanctum::actingAs($this->colleague);
        $this->getJson("/api/reports/{$reportId}")->assertForbidden();

        // Manager creates the summary for the CEO
        Sanctum::actingAs($this->manager);
        $summary = $this->postJson('/api/reports/summaries', [
            'title' => 'خلاصه گزارش‌های هفته',
            'body' => 'جمع‌بندی: سه سفارش حضوری ثبت شد.',
            'report_ids' => [$reportId],
        ])->assertCreated()
            ->assertJsonPath('data.reports.0.id', $reportId)
            ->assertJsonCount(1, 'data.reports');

        $summaryId = $summary->json('data.id');
        $this->assertDatabaseHas('reports', ['id' => $reportId, 'summary_id' => $summaryId]);

        // Owner sees the summary and the raw report attached to it
        Sanctum::actingAs($this->owner);
        $list = $this->getJson('/api/reports/summaries')->assertOk();
        $list->assertJsonPath('data.0.id', $summaryId)
            ->assertJsonPath('data.0.reports.0.id', $reportId)
            ->assertJsonPath('data.0.reports.0.body', 'سه سفارش حضوری ثبت شد.');

        $this->getJson("/api/reports/{$reportId}")->assertOk()
            ->assertJsonPath('data.summary.id', $summaryId);

        // A report can only be included in one summary
        Sanctum::actingAs($this->manager);
        $this->postJson('/api/reports/summaries', [
            'title' => 'تکراری',
            'body' => 'تکراری',
            'report_ids' => [$reportId],
        ])->assertStatus(422);
    }

    public function test_mode_two_sends_report_to_manager_and_ceo_simultaneously(): void
    {
        Sanctum::actingAs($this->expert);

        $created = $this->postJson('/api/reports', [
            'title' => 'گزارش همزمان',
            'body' => 'متن گزارش',
            'route' => Report::ROUTE_MANAGER_AND_CEO,
        ])->assertCreated()
            ->assertJsonCount(2, 'data.recipients');

        $reportId = $created->json('data.id');

        Sanctum::actingAs($this->manager);
        $this->assertTrue(collect($this->getJson('/api/reports?box=inbox')->json('data'))->pluck('id')->contains($reportId));

        Sanctum::actingAs($this->owner);
        $this->assertTrue(collect($this->getJson('/api/reports?box=inbox')->json('data'))->pluck('id')->contains($reportId));
        $this->getJson("/api/reports/{$reportId}")->assertOk();
    }

    public function test_mode_three_requires_owner_assigned_task_and_stays_hidden_from_manager(): void
    {
        Sanctum::actingAs($this->expert);

        $this->postJson('/api/reports', [
            'title' => 'مستقیم غیرمجاز',
            'body' => 'متن',
            'route' => Report::ROUTE_CEO_ONLY,
        ])->assertStatus(422);

        $ownerTask = Task::factory()->forAssignee($this->expert, $this->owner)->create();
        $otherTask = Task::factory()->forAssignee($this->expert, $this->manager)->create();

        // A task created by someone else does not unlock direct reporting
        $this->postJson('/api/reports', [
            'title' => 'مستقیم با تسک مدیر',
            'body' => 'متن',
            'route' => Report::ROUTE_CEO_ONLY,
            'task_id' => $otherTask->id,
        ])->assertStatus(422);

        $created = $this->postJson('/api/reports', [
            'title' => 'گزارش محرمانه مدیرعامل',
            'body' => 'فقط برای مدیرعامل',
            'route' => Report::ROUTE_CEO_ONLY,
            'task_id' => $ownerTask->id,
        ])->assertCreated()
            ->assertJsonPath('data.route', Report::ROUTE_CEO_ONLY)
            ->assertJsonPath('data.basis', Report::BASIS_TASK_FROM_OWNER)
            ->assertJsonCount(1, 'data.recipients')
            ->assertJsonPath('data.recipients.0.user_id', $this->owner->id);

        $reportId = $created->json('data.id');

        Sanctum::actingAs($this->manager);
        $this->assertFalse(collect($this->getJson('/api/reports?box=inbox')->json('data'))->pluck('id')->contains($reportId));
        $this->getJson("/api/reports/{$reportId}")->assertForbidden();

        Sanctum::actingAs($this->owner);
        $this->assertTrue(collect($this->getJson('/api/reports?box=inbox')->json('data'))->pluck('id')->contains($reportId));
    }

    public function test_mode_three_unlocked_by_manager_permission_and_revoked_again(): void
    {
        Sanctum::actingAs($this->manager);
        $this->patchJson("/api/users/{$this->expert->id}/direct-report", ['enabled' => true])->assertOk();

        $this->expert->refresh();
        Sanctum::actingAs($this->expert);
        $this->postJson('/api/reports', [
            'title' => 'گزارش مستقیم با مجوز',
            'body' => 'متن',
            'route' => Report::ROUTE_CEO_ONLY,
        ])->assertCreated()->assertJsonPath('data.basis', Report::BASIS_DIRECT_PERMISSION);

        Sanctum::actingAs($this->manager);
        $this->patchJson("/api/users/{$this->expert->id}/direct-report", ['enabled' => false])->assertOk();

        $this->expert->refresh();
        Sanctum::actingAs($this->expert);
        $this->postJson('/api/reports', [
            'title' => 'بعد از لغو مجوز',
            'body' => 'متن',
            'route' => Report::ROUTE_CEO_ONLY,
        ])->assertStatus(422);
    }

    public function test_staff_reporting_directly_to_ceo_is_normalized_to_ceo_only(): void
    {
        Sanctum::actingAs($this->staff);

        $this->postJson('/api/reports', [
            'title' => 'گزارش ادمین آنلاین',
            'body' => 'فعالیت پیج',
            'route' => Report::ROUTE_MANAGER,
        ])->assertCreated()
            ->assertJsonPath('data.route', Report::ROUTE_CEO_ONLY)
            ->assertJsonPath('data.basis', Report::BASIS_STAFF)
            ->assertJsonCount(1, 'data.recipients')
            ->assertJsonPath('data.recipients.0.user_id', $this->owner->id);

        Sanctum::actingAs($this->owner);
        $this->assertTrue(collect($this->getJson('/api/reports?box=inbox')->json('data'))->pluck('title')->contains('گزارش ادمین آنلاین'));
    }

    public function test_manager_cannot_summarize_reports_from_other_branch_and_employee_cannot_summarize(): void
    {
        $otherManager = User::factory()->supervisor()->create(['manager_id' => $this->owner->id]);
        $otherExpert = User::factory()->employee()->create(['manager_id' => $otherManager->id]);

        Sanctum::actingAs($otherExpert);
        $reportId = $this->postJson('/api/reports', [
            'title' => 'گزارش شعبه دیگر',
            'body' => 'متن',
            'route' => Report::ROUTE_MANAGER_AND_CEO,
        ])->assertCreated()->json('data.id');

        Sanctum::actingAs($this->manager);
        $this->postJson('/api/reports/summaries', [
            'title' => 'نامعتبر',
            'body' => 'نامعتبر',
            'report_ids' => [$reportId],
        ])->assertStatus(422);

        Sanctum::actingAs($this->expert);
        $this->postJson('/api/reports/summaries', [
            'title' => 'نامعتبر',
            'body' => 'نامعتبر',
            'report_ids' => [$reportId],
        ])->assertForbidden();
    }

    public function test_owner_cannot_submit_reports(): void
    {
        Sanctum::actingAs($this->owner);

        $this->postJson('/api/reports', [
            'title' => 'گزارش مالک',
            'body' => 'متن',
            'route' => Report::ROUTE_CEO_ONLY,
        ])->assertForbidden();
    }
}
