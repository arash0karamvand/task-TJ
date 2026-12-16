<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        // Every default role gets ticket creation and the new daily-tasks section.
        $roles = DB::table('roles')->get();
        foreach ($roles as $role) {
            $permissions = json_decode($role->permissions ?? '[]', true) ?: [];
            foreach (['tickets', 'daily_tasks'] as $section) {
                if (! in_array($section, $permissions, true)) {
                    $permissions[] = $section;
                }
            }

            DB::table('roles')->where('id', $role->id)->update([
                'permissions' => json_encode(array_values(array_unique($permissions)), JSON_UNESCAPED_UNICODE),
                'can_create_tickets' => true,
                'updated_at' => now(),
            ]);
        }

        // Seed a default "all" ticket domain. It is not assigned to any role/user by default,
        // so regular users only see their own department until the owner grants a domain.
        $domainId = DB::table('ticket_domains')->where('slug', 'all')->value('id');
        if (! $domainId) {
            $domainId = DB::table('ticket_domains')->insertGetId([
                'name' => 'همه دپارتمان‌ها و کاربران',
                'slug' => 'all',
                'description' => 'ارسال به همهٔ دپارتمان‌ها و کاربران فعال (قابل تخصیص به نقش یا کاربر)',
                'allow_all' => true,
                'is_active' => true,
                'sort_order' => 100,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        $departments = DB::table('departments')->pluck('id');
        foreach ($departments as $departmentId) {
            $exists = DB::table('ticket_domain_departments')
                ->where('ticket_domain_id', $domainId)
                ->where('department_id', $departmentId)
                ->exists();
            if (! $exists) {
                DB::table('ticket_domain_departments')->insert([
                    'ticket_domain_id' => $domainId,
                    'department_id' => $departmentId,
                ]);
            }
        }
    }

    public function down(): void
    {
        // Data changes are intentionally not reverted.
    }
};
