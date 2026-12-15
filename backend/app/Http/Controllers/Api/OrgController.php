<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DepartmentResource;
use App\Http\Resources\UserResource;
use App\Models\Department;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OrgController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $users = User::query()
            ->active()
            ->with(['department:id,name,slug', 'manager:id,name,role'])
            ->orderByRaw("CASE role WHEN 'owner' THEN 0 WHEN 'supervisor' THEN 1 ELSE 2 END")
            ->orderBy('name')
            ->get();

        $owner = $users->firstWhere('role', User::ROLE_OWNER);

        // Build the reporting tree from manager_id; orphans and top-level staff fall under the owner.
        $children = [];
        foreach ($users as $user) {
            if ($owner && (int) $user->id === (int) $owner->id) {
                continue;
            }

            $managerUser = $user->manager_id ? $users->firstWhere('id', $user->manager_id) : null;
            $hasValidManager = $managerUser
                && ($managerUser->isOwner() || $managerUser->isManager());

            $parentId = $hasValidManager ? $managerUser->id : $owner?->id;

            if ($parentId) {
                $children[$parentId][] = $user;
            }
        }

        $build = function (User $user, array $path = []) use (&$build, $children, $request): array {
            $path[] = (int) $user->id;
            $nodes = [];

            foreach ($children[$user->id] ?? [] as $child) {
                if (! in_array((int) $child->id, $path, true)) {
                    $nodes[] = $build($child, $path);
                }
            }

            return [
                'user' => (new UserResource($user))->resolve($request),
                'children' => $nodes,
            ];
        };

        $departments = Department::query()
            ->with([
                'activeUsers' => fn ($query) => $query
                    ->select('id', 'name', 'email', 'role', 'department_id', 'manager_id', 'job_title', 'phone', 'is_active')
                    ->orderByRaw("CASE role WHEN 'owner' THEN 0 WHEN 'supervisor' THEN 1 ELSE 2 END")
                    ->orderBy('name'),
            ])
            ->withCount([
                'tasks as open_tasks_count' => fn ($query) => $query->whereIn('status', Task::OPEN_STATUSES),
                'users as users_count' => fn ($query) => $query->where('is_active', true),
            ])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return response()->json([
            'data' => [
                'owner' => $owner ? (new UserResource($owner))->resolve($request) : null,
                'tree' => $owner ? $build($owner) : null,
                'departments' => DepartmentResource::collection($departments)->resolve($request),
            ],
        ]);
    }
}
