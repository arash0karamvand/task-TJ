<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\RoleResource;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class RoleController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        $this->authorize('viewAny', Role::class);

        $roles = Role::query()
            ->withCount('users')
            ->orderByDesc('is_system')
            ->orderBy('id')
            ->get();

        return RoleResource::collection($roles);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorize('create', Role::class);

        $data = $this->validated($request);

        $slug = ! empty($data['slug'])
            ? Str::slug($data['slug'])
            : Str::slug($data['name']);

        if ($slug === '') {
            $slug = 'role-' . Str::lower(Str::random(6));
        }

        $baseSlug = $slug;
        $counter = 2;
        while (Role::query()->where('slug', $slug)->exists()) {
            $slug = $baseSlug . '-' . $counter;
            $counter++;
        }

        $role = Role::create([
            'name' => $data['name'],
            'slug' => $slug,
            'description' => $data['description'] ?? null,
            'is_manager' => (bool) ($data['is_manager'] ?? false),
            'can_create_tickets' => (bool) ($data['can_create_tickets'] ?? false),
            'permissions' => $this->normalizePermissions($data['permissions'] ?? [], (bool) ($data['is_manager'] ?? false)),
            'is_system' => false,
        ]);

        return (new RoleResource($role->loadCount('users')))
            ->response()
            ->setStatusCode(201);
    }

    public function update(Request $request, Role $role): RoleResource
    {
        $this->authorize('update', $role);

        $data = $this->validated($request, $role);

        $isManager = array_key_exists('is_manager', $data) ? (bool) $data['is_manager'] : $role->is_manager;
        $permissions = array_key_exists('permissions', $data) ? $data['permissions'] : ($role->permissions ?? []);

        $role->fill([
            'name' => $data['name'] ?? $role->name,
            'description' => array_key_exists('description', $data) ? $data['description'] : $role->description,
            'is_manager' => $isManager,
            'can_create_tickets' => array_key_exists('can_create_tickets', $data) ? (bool) $data['can_create_tickets'] : $role->can_create_tickets,
            'permissions' => $this->normalizePermissions($permissions, $isManager),
        ]);

        if (! $role->is_system && ! empty($data['slug'])) {
            $slug = Str::slug($data['slug']);
            if ($slug !== '' && $slug !== $role->slug) {
                $role->slug = $slug;
            }
        }

        $role->save();

        // Keep legacy role column of assigned users in sync when manager-level changed
        DB::transaction(function () use ($role) {
            $role->users()->get()->each(function (User $user) {
                $user->syncRoles($user->roles()->pluck('roles.id')->all());
            });
        });

        return new RoleResource($role->fresh()->loadCount('users'));
    }

    public function destroy(Role $role): JsonResponse
    {
        $this->authorize('delete', $role);

        if ($role->users()->exists()) {
            return response()->json([
                'message' => 'این نقش به کاربرانی تخصیص یافته است؛ ابتدا آن را از کاربران جدا کنید.',
            ], 422);
        }

        $role->delete();

        return response()->json(null, 204);
    }

    private function validated(Request $request, ?Role $role = null): array
    {
        return $request->validate([
            'name' => [
                'required',
                'string',
                'max:120',
                Rule::unique('roles', 'name')->ignore($role?->id),
            ],
            'slug' => [
                'nullable',
                'string',
                'max:120',
                'alpha_dash',
                Rule::unique('roles', 'slug')->ignore($role?->id),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'is_manager' => ['nullable', 'boolean'],
            'can_create_tickets' => ['nullable', 'boolean'],
            'permissions' => ['nullable', 'array'],
            'permissions.*' => ['string', Rule::in(User::SECTIONS)],
        ]);
    }

    private function normalizePermissions(array $permissions, bool $isManager): array
    {
        $permissions = array_values(array_unique($permissions));

        // User management is exclusive to the owner; people directory requires a manager role.
        $permissions = array_values(array_diff($permissions, ['users']));

        if (! $isManager) {
            $permissions = array_values(array_diff($permissions, ['people']));
        }

        return array_values(array_intersect(User::SECTIONS, $permissions));
    }
}
