<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_update_contact_details_but_not_role_or_department(): void
    {
        $department = Department::factory()->create();
        $otherDepartment = Department::factory()->create();
        $user = User::factory()->employee()->create([
            'department_id' => $department->id,
        ]);

        Sanctum::actingAs($user);

        $this->patchJson('/api/profile', [
            'name' => 'نام تازه',
            'phone' => '09121234567',
            'job_title' => 'کارشناس ارشد',
            'role' => User::ROLE_OWNER,
            'department_id' => $otherDepartment->id,
        ])->assertOk()
            ->assertJsonPath('data.name', 'نام تازه')
            ->assertJsonPath('data.role', User::ROLE_EMPLOYEE)
            ->assertJsonPath('data.department_id', $department->id);

        $this->assertDatabaseHas('users', [
            'id' => $user->id,
            'name' => 'نام تازه',
            'phone' => '09121234567',
            'job_title' => 'کارشناس ارشد',
            'role' => User::ROLE_EMPLOYEE,
            'department_id' => $department->id,
        ]);
    }

    public function test_password_change_requires_the_current_password(): void
    {
        $user = User::factory()->create(['password' => 'old-password']);

        Sanctum::actingAs($user);

        $this->patchJson('/api/profile', [
            'current_password' => 'wrong-password',
            'password' => 'new-password',
            'password_confirmation' => 'new-password',
        ])->assertStatus(422)
            ->assertJsonValidationErrors('current_password');

        $this->assertTrue(Hash::check('old-password', $user->fresh()->password));
    }

    public function test_user_can_change_password_with_correct_current_password(): void
    {
        $user = User::factory()->create([
            'email' => 'profile@example.com',
            'password' => 'old-password',
        ]);

        Sanctum::actingAs($user);

        $this->patchJson('/api/profile', [
            'current_password' => 'old-password',
            'password' => 'new-password',
            'password_confirmation' => 'new-password',
        ])->assertOk();

        $this->assertTrue(Hash::check('new-password', $user->fresh()->password));

        $this->postJson('/api/auth/login', [
            'email' => 'profile@example.com',
            'password' => 'new-password',
        ])->assertOk();
    }
}
