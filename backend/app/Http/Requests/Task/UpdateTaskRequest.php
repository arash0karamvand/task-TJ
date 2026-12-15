<?php

namespace App\Http\Requests\Task;

use App\Models\Task;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        /** @var Task $task */
        $task = $this->route('task');

        return $this->user()->can('update', $task);
    }

    protected function prepareForValidation(): void
    {
        if (! $this->user()->isManager()) {
            $this->request->remove('assignee_id');
            $this->request->remove('visibility');
        }
    }

    public function rules(): array
    {
        return [
            'title' => ['sometimes', 'required', 'string', 'max:180'],
            'description' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'priority' => ['sometimes', 'required', Rule::in(Task::PRIORITIES)],
            'assignee_id' => [
                'sometimes',
                'integer',
                Rule::exists('users', 'id')->where('is_active', true),
            ],
            'due_date' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'due_time' => ['sometimes', 'nullable', 'date_format:H:i'],
            'visibility' => ['sometimes', Rule::in(Task::VISIBILITIES)],
        ];
    }
}
