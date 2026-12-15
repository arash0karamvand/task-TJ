<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120)->unique();
            $table->string('slug', 120)->unique();
            $table->string('description', 255)->nullable();
            $table->boolean('is_manager')->default(false);
            $table->boolean('can_create_tickets')->default(false);
            $table->json('permissions')->nullable();
            $table->boolean('is_system')->default(false);
            $table->timestamps();
        });

        Schema::create('role_user', function (Blueprint $table) {
            $table->id();
            $table->foreignId('role_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamps();

            $table->unique(['role_id', 'user_id']);
        });

        $now = now();
        $allSections = ['dashboard', 'tasks', 'calendar', 'people', 'org', 'reports', 'tickets', 'users'];

        $roles = [
            [
                'name' => 'مدیرعامل',
                'slug' => 'owner',
                'description' => 'دسترسی کامل به همهٔ بخش‌ها، کاربران و سطل زباله',
                'is_manager' => true,
                'can_create_tickets' => false,
                'permissions' => $allSections,
                'is_system' => true,
            ],
            [
                'name' => 'مدیر',
                'slug' => 'manager',
                'description' => 'مدیر شاخه: مشاهدهٔ زیرمجموعه‌ها، خلاصهٔ گزارش‌ها و پاسخ به تیکت‌ها',
                'is_manager' => true,
                'can_create_tickets' => false,
                'permissions' => ['dashboard', 'tasks', 'calendar', 'people', 'org', 'reports', 'tickets'],
                'is_system' => true,
            ],
            [
                'name' => 'کارمند',
                'slug' => 'employee',
                'description' => 'کارمند عادی سازمان با دسترسی به فضای کاری و گزارش‌های خود',
                'is_manager' => false,
                'can_create_tickets' => false,
                'permissions' => ['dashboard', 'tasks', 'calendar', 'org', 'reports', 'tickets'],
                'is_system' => true,
            ],
            [
                'name' => 'حسابدار',
                'slug' => 'accountant',
                'description' => 'کارکرد مالی: امکان ایجاد تیکت برای مدیران',
                'is_manager' => false,
                'can_create_tickets' => true,
                'permissions' => ['dashboard', 'tasks', 'calendar', 'org', 'reports', 'tickets'],
                'is_system' => true,
            ],
        ];

        $roleIds = [];
        foreach ($roles as $role) {
            $role['permissions'] = json_encode($role['permissions'], JSON_UNESCAPED_UNICODE);
            $roleIds[$role['slug']] = DB::table('roles')->insertGetId($role + [
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        // Attach built-in roles to existing users (no-op on a fresh database)
        $users = DB::table('users')->get(['id', 'role', 'department_id']);
        if ($users->isNotEmpty()) {
            $accountingId = DB::table('departments')->where('slug', 'accounting')->value('id');

            foreach ($users as $user) {
                $attach = [];

                if ($user->role === 'owner') {
                    $attach[] = $roleIds['owner'];
                } elseif ($user->role === 'supervisor') {
                    $attach[] = $roleIds['manager'];
                } else {
                    $attach[] = $roleIds['employee'];

                    if ($accountingId && (int) $user->department_id === (int) $accountingId) {
                        $attach[] = $roleIds['accountant'];
                    }
                }

                foreach ($attach as $roleId) {
                    DB::table('role_user')->insertOrIgnore([
                        'role_id' => $roleId,
                        'user_id' => $user->id,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('role_user');
        Schema::dropIfExists('roles');
    }
};
