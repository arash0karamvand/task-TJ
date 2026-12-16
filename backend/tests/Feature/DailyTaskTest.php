<?php

namespace Tests\Feature;

use App\Models\DailyTaskOccurrence;
use App\Models\DailyTaskTemplate;
use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DailyTaskTest extends TestCase
{
    use RefreshDatabase;

    private Department $sales;

    private User $owner;

    private User $manager;

    private User $employeeA;

    private User $employeeB;

    protected function setUp(): void
    {
        parent::setUp();

        $this->sales = Department::factory()->create(['name' => 'فروش', 'slug' => 'sales']);
        $this->owner = User::factory()->owner()->create();
        $this->manager = User::factory()->supervisor()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->owner->id,
        ]);
        $this->employeeA = User::factory()->employee()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->manager->id,
        ]);
        $this->employeeB = User::factory()->employee()->create([
            'department_id' => $this->sales->id,
            'manager_id' => $this->manager->id,
        ]);
    }

    private function createTemplate(array $overrides = [])
    {
        Sanctum::actingAs($this->manager);

        return $this->postJson('/api/daily-tasks/templates', array_merge([
            'title' => 'نظافت روزانه',
            'description' => 'نظافت اتاق‌ها',
            'department_id' => $this->sales->id,
            'priority' => 'medium',
            'recurrence' => 'daily',
            'assignee_mode' => 'fixed',
            'start_date' => Carbon::today()->toDateString(),
            'user_ids' => [$this->employeeA->id],
        ], $overrides));
    }

    public function test_manager_creates_daily_template_and_assigned_employee_completes_occurrence(): void
    {
        $created = $this->createTemplate()->assertCreated()
            ->assertJsonPath('data.title', 'نظافت روزانه')
            ->assertJsonPath('data.users.0.id', $this->employeeA->id);

        $templateId = $created->json('data.id');
        $today = Carbon::today()->toDateString();

        Sanctum::actingAs($this->employeeA);
        $response = $this->getJson("/api/daily-tasks?date={$today}")->assertOk()
            ->assertJsonPath('meta.from', $today)
            ->assertJsonPath('meta.can_manage', false);

        $occurrence = collect($response->json('data'))->firstWhere('template_id', $templateId);
        $this->assertNotNull($occurrence);
        $this->assertSame($this->employeeA->id, $occurrence['user_id']);
        $this->assertSame('pending', $occurrence['status']);

        $occurrenceId = $occurrence['id'];
        $this->postJson("/api/daily-tasks/occurrences/{$occurrenceId}/complete", [
            'status' => 'done',
            'note' => 'اتاق‌ها تمیز شد',
        ])->assertOk()
            ->assertJsonPath('data.status', 'done')
            ->assertJsonPath('data.completed_by.id', $this->employeeA->id)
            ->assertJsonPath('data.note', 'اتاق‌ها تمیز شد');

        // Another employee cannot complete someone else's duty.
        Sanctum::actingAs($this->employeeB);
        $this->postJson("/api/daily-tasks/occurrences/{$occurrenceId}/complete", ['status' => 'done'])->assertForbidden();

        // Manager can reset it.
        Sanctum::actingAs($this->manager);
        $this->postJson("/api/daily-tasks/occurrences/{$occurrenceId}/complete", ['status' => 'pending'])
            ->assertOk()
            ->assertJsonPath('data.status', 'pending')
            ->assertJsonPath('data.completed_at', null);
    }

    public function test_weekly_and_monthly_recurrences_generate_only_matching_dates(): void
    {
        $today = Carbon::today();
        $weekday = $today->dayOfWeek;

        $weekly = $this->createTemplate([
            'title' => 'گزارش هفتگی',
            'recurrence' => 'weekly',
            'weekdays' => [$weekday],
        ])->assertCreated();
        $weeklyId = $weekly->json('data.id');

        $monthly = $this->createTemplate([
            'title' => 'شمارش انبار ماهانه',
            'recurrence' => 'monthly',
            'day_of_month' => $today->day,
            'user_ids' => [$this->employeeB->id],
        ])->assertCreated();
        $monthlyId = $monthly->json('data.id');

        $from = $today->toDateString();
        $to = $today->copy()->addDays(6)->toDateString();
        $asEmployee = $this->getJson("/api/daily-tasks?from={$from}&to={$to}")->assertOk()->json('data');

        $weeklyOccurrences = collect($asEmployee)->where('template_id', $weeklyId)->values();
        $this->assertCount(1, $weeklyOccurrences);
        $this->assertSame($from, $weeklyOccurrences[0]['due_date']);

        $monthlyOccurrences = collect($asEmployee)->where('template_id', $monthlyId)->values();
        $this->assertCount(1, $monthlyOccurrences);
        $this->assertSame($from, $monthlyOccurrences[0]['due_date']);

        // A day without the weekly weekday creates nothing.
        $otherDay = $today->copy()->addDays(1);
        if ($otherDay->dayOfWeek === $weekday) {
            $otherDay->addDay();
        }
        $single = $this->getJson('/api/daily-tasks?date='.$otherDay->toDateString())->assertOk()->json('data');
        $this->assertCount(0, collect($single)->where('template_id', $weeklyId));
    }

    public function test_rotation_assignee_mode_rotates_between_users_by_day(): void
    {
        $start = Carbon::today();
        $response = $this->createTemplate([
            'title' => 'چای و پذیرایی',
            'recurrence' => 'daily',
            'assignee_mode' => 'rotation',
            'start_date' => $start->toDateString(),
            'user_ids' => [$this->employeeA->id, $this->employeeB->id],
        ])->assertCreated();
        $templateId = $response->json('data.id');

        $from = $start->toDateString();
        $to = $start->copy()->addDays(3)->toDateString();
        $occurrences = collect($this->getJson("/api/daily-tasks?from={$from}&to={$to}")->assertOk()->json('data'))
            ->where('template_id', $templateId)
            ->sortBy('due_date')
            ->values();

        $this->assertCount(4, $occurrences);
        $assigned = $occurrences->pluck('user_id')->all();
        $this->assertSame([
            $this->employeeA->id,
            $this->employeeB->id,
            $this->employeeA->id,
            $this->employeeB->id,
        ], $assigned);
    }

    public function test_only_managers_can_manage_templates_and_validation_rules_apply(): void
    {
        $this->createTemplate(['recurrence' => 'weekly', 'weekdays' => []])
            ->assertStatus(422)->assertJsonValidationErrors('weekdays');
        $this->createTemplate(['recurrence' => 'monthly', 'day_of_month' => null])
            ->assertStatus(422)->assertJsonValidationErrors('day_of_month');
        $this->createTemplate([
            'start_date' => Carbon::today()->toDateString(),
            'end_date' => Carbon::today()->subDay()->toDateString(),
        ])->assertStatus(422)->assertJsonValidationErrors('end_date');
        $this->createTemplate(['user_ids' => []])->assertStatus(422)->assertJsonValidationErrors('user_ids');

        Sanctum::actingAs($this->employeeA);
        $this->postJson('/api/daily-tasks/templates', [
            'title' => 'غیرمجاز',
            'recurrence' => 'daily',
            'user_ids' => [$this->employeeA->id],
        ])->assertForbidden();
        $this->getJson('/api/daily-tasks/templates')->assertOk();

        Sanctum::actingAs($this->manager);
        $template = DailyTaskTemplate::query()->first();
        if ($template) {
            $this->patchJson("/api/daily-tasks/templates/{$template->id}", ['title' => 'ویرایش‌شده'])->assertOk();
            $this->deleteJson("/api/daily-tasks/templates/{$template->id}")->assertNoContent();
            $this->assertDatabaseMissing('daily_task_templates', ['id' => $template->id]);
        }

        $this->getJson('/api/daily-tasks?from=2026-01-01&to=2026-06-01')->assertStatus(422);
    }
}
