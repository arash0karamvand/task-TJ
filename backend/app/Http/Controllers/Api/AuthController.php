<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(LoginRequest $request): JsonResponse
    {
        $data = $request->validated();
        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'ایمیل یا رمز عبور نادرست است.'], 401);
        }

        if (! $user->is_active) {
            return response()->json(['message' => 'این حساب کاربری غیرفعال شده است.'], 403);
        }

        $expiresAt = now()->addDays(30);
        $token = $user->createToken($data['device_name'] ?? 'web', ['*'], $expiresAt)->plainTextToken;

        return response()->json([
            'data' => [
                'token' => $token,
                'expires_at' => $expiresAt->toIso8601String(),
                'user' => new UserResource($user->load(['department', 'manager:id,name,role'])),
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return response()->json(null, 204);
    }

    public function me(Request $request): UserResource
    {
        return $this->profileResource($request->user());
    }

    public function updateProfile(UpdateProfileRequest $request): UserResource
    {
        $user = $request->user();
        $data = $request->safe()->only(['name', 'phone', 'job_title']);

        if ($request->filled('password')) {
            if (! Hash::check((string) $request->input('current_password'), $user->password)) {
                throw ValidationException::withMessages([
                    'current_password' => 'رمز عبور فعلی نادرست است.',
                ]);
            }

            $data['password'] = (string) $request->input('password');
        }

        $user->fill($data)->save();

        return $this->profileResource($user->fresh());
    }

    private function profileResource(User $user): UserResource
    {
        $user->load(['department', 'manager:id,name,role'])->loadCount([
            'assignedTasks as open_tasks_count' => fn ($query) => $query->whereIn('status', Task::OPEN_STATUSES),
            'assignedTasks as done_tasks_count' => fn ($query) => $query->where('status', Task::STATUS_DONE),
            'assignedTasks as overdue_tasks_count' => fn ($query) => $query
                ->whereIn('status', Task::OPEN_STATUSES)
                ->whereNotNull('due_date')
                ->whereDate('due_date', '<', today()),
        ]);

        return new UserResource($user->load(['department', 'manager:id,name,role']));
    }
}
