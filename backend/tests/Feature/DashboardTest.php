<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    private Department $sales;

    private Department $warehouse;

    private User $supervisor;

    private User $employee;

    private User $otherEmployee;

    protected function setUp(): void
    {
        parent::setUp();

        $this->sales = Department::factory()->create();
        $this->warehouse = Department::factory()->create();

        $this->supervisor = User::factory()->supervisor()->create(['department_id' => $this->sales->id]);
        $this->employee = User::factory()->employee()->create(['department_id' => $this->sales->id]);
        $this->otherEmployee = User::factory()->employee()->create(['department_id' => $this->warehouse->id]);
    }

    public function test_employee_dashboard_only_counts_visible_tasks(): void
    {
        $mine = Task::factory()->forAssignee($this->employee, $this->supervisor)->create([
            'due_date' => today()->toDateString(),
            'status' => Task::STATUS_TODO,
        ]);

        $others = Task::factory()->forAssignee($this->otherEmployee, $this->supervisor)->create([
            'due_date' => today()->toDateString(),
            'status' => Task::STATUS_TODO,
        ]);

        Sanctum::actingAs($this->employee);

        $response = $this->getJson('/api/dashboard')->assertOk();

        $response->assertJsonPath('data.stats.open', 1);
        $response->assertJsonPath('data.stats.tomorrow', 0);
        $this->assertTrue(collect($response->json('data.mine'))->pluck('id')->contains($mine->id));
        $this->assertFalse(collect($response->json('data.mine'))->pluck('id')->contains($others->id));
        $response->assertJsonPath('data.team', null);
    }

    public function test_manager_dashboard_includes_tomorrow_tasks_for_the_whole_team(): void
    {
        $tomorrow = today()->addDay()->toDateString();

        $tomorrowTask = Task::factory()->forAssignee($this->otherEmployee, $this->supervisor)->create([
            'due_date' => $tomorrow,
            'status' => Task::STATUS_TODO,
            'title' => 'کار فردای تیم',
        ]);

        Task::factory()->forAssignee($this->otherEmployee, $this->supervisor)->create([
            'due_date' => $tomorrow,
            'status' => Task::STATUS_DONE,
            'title' => 'کار انجام‌شده',
            'completed_at' => now(),
        ]);

        Sanctum::actingAs($this->supervisor);

        $response = $this->getJson('/api/dashboard')->assertOk();

        $response->assertJsonPath('data.stats.tomorrow', 1);
        $this->assertTrue(collect($response->json('data.tomorrow'))->pluck('id')->contains($tomorrowTask->id));
        $response->assertJsonStructure(['data' => ['team' => ['users_count', 'open_tasks']]]);
    }

    public function test_priorities_are_aggregated_for_open_tasks(): void
    {
        Task::factory()->forAssignee($this->employee, $this->supervisor)->create([
            'priority' => Task::PRIORITY_URGENT,
            'status' => Task::STATUS_TODO,
        ]);

        Task::factory()->forAssignee($this->employee, $this->supervisor)->create([
            'priority' => Task::PRIORITY_URGENT,
            'status' => Task::STATUS_IN_PROGRESS,
        ]);

        Task::factory()->forAssignee($this->employee, $this->supervisor)->create([
            'priority' => Task::PRIORITY_LOW,
            'status' => Task::STATUS_DONE,
            'completed_at' => now(),
        ]);

        Sanctum::actingAs($this->employee);

        $this->getJson('/api/dashboard')
            ->assertOk()
            ->assertJsonPath('data.priorities.urgent', 2)
            ->assertJsonPath('data.priorities.low', 0);
    }
}
