<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class UserManagementTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $supervisor;

    private Department $department;

    protected function setUp(): void
    {
        parent::setUp();

        $this->department = Department::factory()->create();

        $this->owner = User::factory()->owner()->create(['department_id' => $this->department->id]);
        $this->supervisor = User::factory()->supervisor()->create(['department_id' => $this->department->id]);
    }

    public function test_owner_can_create_an_employee(): void
    {
        Sanctum::actingAs($this->owner);

        $this->postJson('/api/users', [
            'name' => 'کارمند جدید',
            'email' => 'new@example.com',
            'password' => 'password123',
            'role' => User::ROLE_EMPLOYEE,
            'department_id' => $this->department->id,
            'job_title' => 'کارشناس',
        ])->assertCreated()
            ->assertJsonPath('data.email', 'new@example.com');

        $this->assertDatabaseHas('users', [
            'email' => 'new@example.com',
            'role' => User::ROLE_EMPLOYEE,
        ]);
    }

    public function test_supervisor_cannot_create_users(): void
    {
        Sanctum::actingAs($this->supervisor);

        $this->postJson('/api/users', [
            'name' => 'کارمند جدید',
            'email' => 'new@example.com',
            'password' => 'password123',
            'role' => User::ROLE_EMPLOYEE,
        ])->assertForbidden();
    }

    public function test_owner_role_cannot_be_created_through_api(): void
    {
        Sanctum::actingAs($this->owner);

        $this->postJson('/api/users', [
            'name' => 'مالک دوم',
            'email' => 'owner2@example.com',
            'password' => 'password123',
            'role' => User::ROLE_OWNER,
        ])->assertStatus(422);
    }

    public function test_owner_can_update_user_role_and_department(): void
    {
        $employee = User::factory()->employee()->create(['department_id' => $this->department->id]);

        Sanctum::actingAs($this->owner);

        $this->patchJson("/api/users/{$employee->id}", [
            'role' => User::ROLE_SUPERVISOR,
            'job_title' => 'مدیر فروش',
        ])->assertOk()
            ->assertJsonPath('data.role', User::ROLE_SUPERVISOR);

        $this->assertDatabaseHas('users', [
            'id' => $employee->id,
            'role' => User::ROLE_SUPERVISOR,
            'job_title' => 'مدیر فروش',
        ]);
    }

    public function test_owner_can_toggle_active_status_but_not_for_owner_account(): void
    {
        $employee = User::factory()->employee()->create(['department_id' => $this->department->id]);

        Sanctum::actingAs($this->owner);

        $this->patchJson("/api/users/{$employee->id}/toggle-active")
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->patchJson("/api/users/{$this->owner->id}/toggle-active")->assertForbidden();
    }

    public function test_supervisor_only_lists_users_of_their_own_branch(): void
    {
        $employee = User::factory()->employee()->create([
            'department_id' => $this->department->id,
            'manager_id' => $this->supervisor->id,
        ]);
        $outsider = User::factory()->employee()->create(['department_id' => $this->department->id]);

        Sanctum::actingAs($this->supervisor);

        $response = $this->getJson('/api/users')->assertOk();
        $ids = collect($response->json('data'))->pluck('id');

        $this->assertTrue($ids->contains($employee->id));
        $this->assertTrue($ids->contains($this->supervisor->id));
        $this->assertFalse($ids->contains($outsider->id));
        $this->assertFalse($ids->contains($this->owner->id));
    }

    public function test_employee_cannot_list_users(): void
    {
        $employee = User::factory()->employee()->create(['department_id' => $this->department->id]);

        Sanctum::actingAs($employee);

        $this->getJson('/api/users')->assertForbidden();
    }
}
