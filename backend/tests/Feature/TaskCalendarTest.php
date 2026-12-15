<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TaskCalendarTest extends TestCase
{
    use RefreshDatabase;

    private Department $department;

    private User $supervisor;

    private User $employee;

    private User $colleague;

    protected function setUp(): void
    {
        parent::setUp();

        $this->department = Department::factory()->create();
        $this->supervisor = User::factory()->supervisor()->create(['department_id' => $this->department->id]);
        $this->employee = User::factory()->employee()->create(['department_id' => $this->department->id]);
        $this->colleague = User::factory()->employee()->create(['department_id' => $this->department->id]);
    }

    public function test_calendar_returns_tasks_inside_the_requested_range(): void
    {
        $today = today()->toDateString();
        $tomorrow = today()->addDay()->toDateString();

        $todayTask = Task::factory()->forAssignee($this->employee, $this->supervisor)->create([
            'due_date' => $today,
            'title' => 'کار امروز',
        ]);

        $tomorrowTask = Task::factory()->forAssignee($this->employee, $this->supervisor)->create([
            'due_date' => $tomorrow,
            'title' => 'کار فردا',
        ]);

        $outside = Task::factory()->forAssignee($this->employee, $this->supervisor)->create([
            'due_date' => today()->addDays(10)->toDateString(),
            'title' => 'کار خارج از بازه',
        ]);

        Sanctum::actingAs($this->employee);

        $response = $this->getJson("/api/tasks/calendar?from={$today}&to={$tomorrow}")->assertOk();

        $days = collect($response->json('data.days'));

        $this->assertCount(2, $days);
        $this->assertSame(1, $days->firstWhere('date', $today)['total']);
        $this->assertSame(1, $days->firstWhere('date', $tomorrow)['total']);
        $this->assertArrayHasKey('urgent', $days->firstWhere('date', $today)['priorities']);

        $ids = $days->flatMap(fn (array $day) => collect($day['tasks'])->pluck('id'));

        $this->assertTrue($ids->contains($todayTask->id));
        $this->assertTrue($ids->contains($tomorrowTask->id));
        $this->assertFalse($ids->contains($outside->id));
    }

    public function test_calendar_hides_private_tasks_from_colleagues(): void
    {
        $today = today()->toDateString();

        Task::factory()->forAssignee($this->colleague, $this->supervisor)->create([
            'due_date' => $today,
            'visibility' => Task::VISIBILITY_PRIVATE,
            'title' => 'محرمانه',
        ]);

        Sanctum::actingAs($this->employee);

        $this->getJson("/api/tasks/calendar?from={$today}&to={$today}")
            ->assertOk()
            ->assertJsonMissing(['title' => 'محرمانه']);
    }

    public function test_employee_cannot_use_group_by_assignee_view(): void
    {
        Sanctum::actingAs($this->employee);

        $this->getJson('/api/tasks/grouped?by=assignee')->assertForbidden();
    }

    public function test_supervisor_can_group_open_tasks_by_assignee(): void
    {
        Task::factory()->forAssignee($this->employee, $this->supervisor)->create([
            'status' => Task::STATUS_TODO,
        ]);

        Sanctum::actingAs($this->supervisor);

        $response = $this->getJson('/api/tasks/grouped?by=assignee')
            ->assertOk()
            ->assertJsonPath('data.by', 'assignee');

        $assigneeIds = collect($response->json('data.groups'))->pluck('user.id');

        $this->assertTrue($assigneeIds->contains($this->employee->id));
    }

    public function test_grouped_by_priority_contains_all_priority_buckets(): void
    {
        Sanctum::actingAs($this->employee);

        $response = $this->getJson('/api/tasks/grouped?by=priority')->assertOk();

        $keys = collect($response->json('data.groups'))->pluck('key')->all();

        $this->assertEqualsCanonicalizing(Task::PRIORITIES, $keys);
    }
}
