<?php

namespace Database\Factories;

use App\Models\Department;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\User>
 */
class UserFactory extends Factory
{
    protected static ?string $password;

    public function definition(): array
    {
        return [
            'name' => fake()->name(),
            'email' => fake()->unique()->safeEmail(),
            'email_verified_at' => now(),
            'password' => static::$password ??= Hash::make('password'),
            'remember_token' => Str::random(10),
            'role' => User::ROLE_EMPLOYEE,
            'department_id' => Department::factory(),
            'job_title' => null,
            'phone' => null,
            'is_active' => true,
        ];
    }

    public function unverified(): static
    {
        return $this->state(fn (array $attributes) => [
            'email_verified_at' => null,
        ]);
    }

    public function owner(): static
    {
        return $this->state(fn (array $attributes) => [
            'role' => User::ROLE_OWNER,
        ]);
    }

    public function supervisor(): static
    {
        return $this->state(fn (array $attributes) => [
            'role' => User::ROLE_SUPERVISOR,
        ]);
    }

    public function employee(): static
    {
        return $this->state(fn (array $attributes) => [
            'role' => User::ROLE_EMPLOYEE,
        ]);
    }

    public function inactive(): static
    {
        return $this->state(fn (array $attributes) => [
            'is_active' => false,
        ]);
    }

    public function configure(): static
    {
        return $this->afterCreating(function (User $user) {
            $slugs = match ($user->role) {
                User::ROLE_OWNER => [Role::OWNER_SLUG],
                User::ROLE_SUPERVISOR => [Role::MANAGER_SLUG],
                default => [Role::EMPLOYEE_SLUG],
            };

            if ($user->role === User::ROLE_EMPLOYEE && $user->department_id) {
                $departmentSlug = Department::query()->whereKey($user->department_id)->value('slug');
                if ($departmentSlug === 'accounting') {
                    $slugs[] = Role::ACCOUNTANT_SLUG;
                }
            }

            $ids = Role::query()->whereIn('slug', $slugs)->pluck('id')->all();

            if ($ids !== []) {
                $user->syncRoles($ids);
            }
        });
    }
}
