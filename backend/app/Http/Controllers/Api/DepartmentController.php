<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Department\DepartmentRequest;
use App\Http\Resources\DepartmentResource;
use App\Models\Department;
use App\Models\Task;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Str;

class DepartmentController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Department::class);

        $departments = Department::query()
            ->withCount([
                'users' => fn ($query) => $query->where('is_active', true),
                'tasks as open_tasks_count' => fn ($query) => $query->whereIn('status', Task::OPEN_STATUSES),
            ])
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return DepartmentResource::collection($departments);
    }

    public function store(DepartmentRequest $request): JsonResponse
    {
        $data = $request->validated();

        if (empty($data['slug'])) {
            $data['slug'] = 'dept-' . Str::lower(Str::random(8));
        }

        $department = Department::create($data);

        return (new DepartmentResource($department))
            ->response()
            ->setStatusCode(201);
    }

    public function update(DepartmentRequest $request, Department $department): DepartmentResource
    {
        $department->update($request->validated());

        return new DepartmentResource($department);
    }

    public function destroy(Request $request, Department $department): JsonResponse
    {
        $this->authorize('delete', $department);

        if ($department->users()->exists() || $department->tasks()->exists()) {
            return response()->json([
                'message' => 'این دپارتمان دارای کاربر یا تسک است و قابل حذف نیست.',
            ], 422);
        }

        $department->delete();

        return response()->json(null, 204);
    }
}
