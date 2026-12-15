<?php

namespace App\Http\Requests\User;

use App\Models\User;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        /** @var User $target */
        $target = $this->route('user');

        return $this->user()->can('update', $target);
    }

    public function rules(): array
    {
        /** @var User $target */
        $target = $this->route('user');

        return [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'email' => [
                'sometimes',
                'required',
                'string',
                'email',
                'max:190',
                Rule::unique('users', 'email')->ignore($target->id),
            ],
            'password' => ['sometimes', 'nullable', 'string', 'min:8', 'max:100'],
            'role' => ['sometimes', 'nullable', Rule::in([User::ROLE_EMPLOYEE, User::ROLE_SUPERVISOR])],
            'role_ids' => ['sometimes', 'nullable', 'array', 'min:1'],
            'role_ids.*' => ['integer', 'distinct', 'exists:roles,id'],
            'department_id' => ['sometimes', 'nullable', 'integer', 'exists:departments,id'],
            'manager_id' => [
                'sometimes',
                'nullable',
                'integer',
                Rule::exists('users', 'id')->where(fn ($query) => $query
                    ->whereIn('role', [User::ROLE_OWNER, User::ROLE_SUPERVISOR])
                    ->where('is_active', true)),
                Rule::notIn([$target->id]),
            ],
            'job_title' => ['sometimes', 'nullable', 'string', 'max:120'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'is_active' => ['sometimes', 'boolean'],
            'section_access' => ['sometimes', 'nullable', 'array'],
            'section_access.*' => ['string', Rule::in(User::SECTIONS)],
            'can_report_direct' => ['sometimes', 'boolean'],
        ];
    }
}
