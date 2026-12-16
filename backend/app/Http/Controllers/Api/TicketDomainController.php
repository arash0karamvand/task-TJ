<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\TicketDomain;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TicketDomainController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $this->authorize('manageDomains', \App\Models\Ticket::class);

        $domains = TicketDomain::query()
            ->with([
                'departments:id,name,slug,is_high_priority',
                'roles:id,name,slug',
                'users:id,name,email,role,department_id',
            ])
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        return response()->json([
            'data' => $domains->map(fn (TicketDomain $domain) => $this->payload($domain))->values(),
            'meta' => [
                'departments' => \App\Models\Department::query()->orderBy('sort_order')->get(['id', 'name', 'slug', 'is_high_priority']),
                'roles' => Role::query()->orderBy('id')->get(['id', 'name', 'slug']),
                'users' => User::query()
                    ->where('is_active', true)
                    ->whereNull('left_at')
                    ->with('department:id,name')
                    ->orderBy('name')
                    ->get()
                    ->map(fn (User $u) => [
                        'id' => $u->id,
                        'name' => $u->name,
                        'email' => $u->email,
                        'role' => $u->role,
                        'department' => $u->department?->name,
                    ]),
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $this->authorize('manageDomains', \App\Models\Ticket::class);
        $data = $this->validated($request);

        $slug = ! empty($data['slug']) ? Str::slug($data['slug']) : Str::slug($data['name']);
        if ($slug === '') {
            $slug = 'domain-'.Str::lower(Str::random(6));
        }
        $base = $slug;
        $counter = 2;
        while (TicketDomain::query()->where('slug', $slug)->exists()) {
            $slug = $base.'-'.$counter;
            $counter++;
        }

        $domain = DB::transaction(function () use ($data, $slug, $request) {
            $domain = TicketDomain::create([
                'name' => $data['name'],
                'slug' => $slug,
                'description' => $data['description'] ?? null,
                'allow_all' => (bool) ($data['allow_all'] ?? false),
                'is_active' => (bool) ($data['is_active'] ?? true),
                'sort_order' => (int) ($data['sort_order'] ?? 0),
            ]);
            $this->syncRelations($domain, $data, $request);

            return $domain;
        });

        return $this->singleResponse($domain, 201);
    }

    public function update(Request $request, TicketDomain $domain): JsonResponse
    {
        $this->authorize('manageDomains', \App\Models\Ticket::class);
        $data = $this->validated($request, $domain);

        DB::transaction(function () use ($domain, $data, $request) {
            $update = [
                'name' => $data['name'] ?? $domain->name,
                'description' => array_key_exists('description', $data) ? $data['description'] : $domain->description,
                'allow_all' => array_key_exists('allow_all', $data) ? (bool) $data['allow_all'] : $domain->allow_all,
                'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : $domain->is_active,
                'sort_order' => array_key_exists('sort_order', $data) ? (int) $data['sort_order'] : $domain->sort_order,
            ];
            if (! empty($data['slug']) && Str::slug($data['slug']) !== $domain->slug) {
                $slug = Str::slug($data['slug']);
                if ($slug !== '' && ! TicketDomain::query()->where('slug', $slug)->whereKeyNot($domain->id)->exists()) {
                    $update['slug'] = $slug;
                }
            }
            $domain->fill($update)->save();
            $this->syncRelations($domain, $data, $request);
        });

        return $this->singleResponse($domain->fresh(), 200);
    }

    public function destroy(Request $request, TicketDomain $domain): JsonResponse
    {
        $this->authorize('manageDomains', \App\Models\Ticket::class);
        $domain->delete();

        return response()->json(null, 204);
    }

    private function validated(Request $request, ?TicketDomain $domain = null): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'slug' => [
                'nullable',
                'string',
                'alpha_dash',
                'max:120',
                Rule::unique('ticket_domains', 'slug')->ignore($domain?->id),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'allow_all' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'department_ids' => ['nullable', 'array'],
            'department_ids.*' => ['integer', 'distinct', 'exists:departments,id'],
            'role_ids' => ['nullable', 'array'],
            'role_ids.*' => ['integer', 'distinct', 'exists:roles,id'],
            'user_ids' => ['nullable', 'array'],
            'user_ids.*' => ['integer', 'distinct', 'exists:users,id'],
        ]);
    }

    private function syncRelations(TicketDomain $domain, array $data, Request $request): void
    {
        if ($request->has('department_ids')) {
            $domain->departments()->sync($data['department_ids'] ?? []);
        }
        if ($request->has('role_ids')) {
            $domain->roles()->sync($data['role_ids'] ?? []);
        }
        if ($request->has('user_ids')) {
            $domain->users()->sync($data['user_ids'] ?? []);
        }
    }

    private function singleResponse(TicketDomain $domain, int $status): JsonResponse
    {
        $domain->load([
            'departments:id,name,slug,is_high_priority',
            'roles:id,name,slug',
            'users:id,name,email,role,department_id',
        ]);

        return response()->json(['data' => $this->payload($domain)], $status);
    }

    private function payload(TicketDomain $domain): array
    {
        return [
            'id' => $domain->id,
            'name' => $domain->name,
            'slug' => $domain->slug,
            'description' => $domain->description,
            'allow_all' => (bool) $domain->allow_all,
            'is_active' => (bool) $domain->is_active,
            'sort_order' => (int) $domain->sort_order,
            'departments' => $domain->departments->map(fn ($d) => [
                'id' => $d->id,
                'name' => $d->name,
                'slug' => $d->slug,
                'is_high_priority' => (bool) $d->is_high_priority,
            ])->values(),
            'roles' => $domain->roles->map(fn ($r) => [
                'id' => $r->id,
                'name' => $r->name,
                'slug' => $r->slug,
            ])->values(),
            'users' => $domain->users->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role,
                'department_id' => $u->department_id,
            ])->values(),
            'created_at' => $domain->created_at?->toIso8601String(),
        ];
    }
}
