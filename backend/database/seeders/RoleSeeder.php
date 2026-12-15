<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        $roles = [
            [
                'slug' => Role::OWNER_SLUG,
                'name' => 'مدیرعامل',
                'description' => 'دسترسی کامل به همهٔ بخش‌ها، کاربران و سطل زباله',
                'is_manager' => true,
                'can_create_tickets' => false,
                'permissions' => User::SECTIONS,
                'is_system' => true,
            ],
            [
                'slug' => Role::MANAGER_SLUG,
                'name' => 'مدیر',
                'description' => 'مدیر شاخه: مشاهدهٔ زیرمجموعه‌ها، خلاصهٔ گزارش‌ها و پاسخ به تیکت‌ها',
                'is_manager' => true,
                'can_create_tickets' => false,
                'permissions' => ['dashboard', 'tasks', 'calendar', 'people', 'org', 'reports', 'tickets'],
                'is_system' => true,
            ],
            [
                'slug' => Role::EMPLOYEE_SLUG,
                'name' => 'کارمند',
                'description' => 'کارمند عادی سازمان با دسترسی به فضای کاری و گزارش‌های خود',
                'is_manager' => false,
                'can_create_tickets' => false,
                'permissions' => ['dashboard', 'tasks', 'calendar', 'org', 'reports', 'tickets'],
                'is_system' => true,
            ],
            [
                'slug' => Role::ACCOUNTANT_SLUG,
                'name' => 'حسابدار',
                'description' => 'کارکرد مالی: امکان ایجاد تیکت برای مدیران',
                'is_manager' => false,
                'can_create_tickets' => true,
                'permissions' => ['dashboard', 'tasks', 'calendar', 'org', 'reports', 'tickets'],
                'is_system' => true,
            ],
        ];

        foreach ($roles as $role) {
            Role::query()->updateOrCreate(['slug' => $role['slug']], $role);
        }
    }
}
