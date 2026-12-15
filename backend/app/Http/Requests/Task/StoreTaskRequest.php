<?php

namespace App\Http\Requests\Task;

use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTaskRequest extends FormRequest
{
    public function authorize(): bool
    {
        $assignee = User::find($this->input('assignee_id'));

        if (! $assignee) {
            return true;
        }

        return $this->user()->can('assignTo', [Task::class, $assignee]);
    }

    protected function prepareForValidation(): void
    {
        if (! $this->user()->isManager()) {
            $this->merge(['visibility' => Task::VISIBILITY_DEPARTMENT]);
        }
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:5000'],
            'priority' => ['required', Rule::in(Task::PRIORITIES)],
            'assignee_id' => [
                'required',
                'integer',
                Rule::exists('users', 'id')->where('is_active', true),
            ],
            'due_date' => ['nullable', 'date_format:Y-m-d'],
            'due_time' => ['nullable', 'date_format:H:i'],
            'visibility' => ['nullable', Rule::in(Task::VISIBILITIES)],
        ];
    }
}
