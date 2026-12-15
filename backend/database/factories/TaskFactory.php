<?php

namespace Database\Factories;

use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends \Illuminate\Database\Eloquent\Factories\Factory<\App\Models\Task>
 */
class TaskFactory extends Factory
{
    protected $model = Task::class;

    public function definition(): array
    {
        $assignee = User::factory();

        return [
            'title' => fake()->sentence(4),
            'description' => fake()->optional()->paragraph(),
            'priority' => fake()->randomElement(Task::PRIORITIES),
            'status' => Task::STATUS_TODO,
            'assignee_id' => $assignee,
            'creator_id' => User::factory(),
            'department_id' => null,
            'due_date' => null,
            'due_time' => null,
            'visibility' => Task::VISIBILITY_DEPARTMENT,
            'completed_at' => null,
        ];
    }

    public function forAssignee(User $user, ?User $creator = null): static
    {
        return $this->state(fn (array $attributes) => [
            'assignee_id' => $user->id,
            'creator_id' => $creator?->id ?? $user->id,
            'department_id' => $user->department_id,
        ]);
    }

    public function private(): static
    {
        return $this->state(fn (array $attributes) => [
            'visibility' => Task::VISIBILITY_PRIVATE,
        ]);
    }
}
