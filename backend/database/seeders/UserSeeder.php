<?php

namespace Database\Seeders;

use App\Models\Department;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;

class UserSeeder extends Seeder
{
    public function run(): void
    {
        $management = Department::where('slug', 'management')->first();
        $sales = Department::where('slug', 'sales')->first();
        $onlineSales = Department::where('slug', 'online-sales')->first();
        $crm = Department::where('slug', 'crm')->first();
        $warehouse = Department::where('slug', 'warehouse')->first();
        $accounting = Department::where('slug', 'accounting')->first();

        $users = [
            [
                'email' => 'owner@takhtjamshid.ir',
                'name' => 'رضا تخت‌جمشیدی',
                'role' => User::ROLE_OWNER,
                'department_id' => $management?->id,
                'manager_email' => null,
                'job_title' => 'مدیرعامل / مالک',
                'phone' => '09120000001',
            ],
            [
                'email' => 'supervisor@takhtjamshid.ir',
                'name' => 'سارا محمدی',
                'role' => User::ROLE_SUPERVISOR,
                'department_id' => $sales?->id,
                'manager_email' => 'owner@takhtjamshid.ir',
                'job_title' => 'مدیر فروش حضوری',
                'phone' => '09120000002',
            ],
            [
                'email' => 'sales@takhtjamshid.ir',
                'name' => 'مهدی رضایی',
                'role' => User::ROLE_EMPLOYEE,
                'department_id' => $sales?->id,
                'manager_email' => 'supervisor@takhtjamshid.ir',
                'job_title' => 'کارشناس فروش حضوری',
                'phone' => '09120000003',
            ],
            [
                'email' => 'admin@takhtjamshid.ir',
                'name' => 'امیر قاسمی',
                'role' => User::ROLE_EMPLOYEE,
                'department_id' => $onlineSales?->id,
                // بخش فروش آنلاین فعلاً مدیر میانی ندارد؛ مدیر او یک درجه بالاتر یعنی مدیرعامل است.
                'manager_email' => null,
                'job_title' => 'ادمین آنلاین (محتوا و پیج)',
                'phone' => '09120000006',
            ],
            [
                'email' => 'crm@takhtjamshid.ir',
                'name' => 'نگار کریمی',
                'role' => User::ROLE_EMPLOYEE,
                'department_id' => $crm?->id,
                'manager_email' => 'owner@takhtjamshid.ir',
                'job_title' => 'کارشناس CRM',
                'phone' => '09120000007',
            ],
            [
                'email' => 'warehouse@takhtjamshid.ir',
                'name' => 'حسین کاظمی',
                'role' => User::ROLE_EMPLOYEE,
                'department_id' => $warehouse?->id,
                'manager_email' => 'owner@takhtjamshid.ir',
                'job_title' => 'انباردار (بسته‌بندی و ارسال سفارش‌های آنلاین)',
                'phone' => '09120000004',
            ],
            [
                'email' => 'accounting@takhtjamshid.ir',
                'name' => 'نیلوفر احمدی',
                'role' => User::ROLE_EMPLOYEE,
                'department_id' => $accounting?->id,
                'manager_email' => 'owner@takhtjamshid.ir',
                'job_title' => 'حسابدار (ستادی)',
                'phone' => '09120000005',
            ],
        ];

        $userModels = [];

        foreach ($users as $record) {
            $managerEmail = $record['manager_email'];
            unset($record['manager_email']);

            $user = User::query()->updateOrCreate(
                ['email' => $record['email']],
                $record + [
                    'password' => 'password',
                    'is_active' => true,
                    'email_verified_at' => now(),
                ]
            );

            $user->manager_id = $managerEmail
                ? User::where('email', $managerEmail)->value('id')
                : null;
            $user->save();

            $userModels[$record['email']] = $user;
        }

        $roleIds = Role::query()->pluck('id', 'slug');
        $roleMap = [
            'owner@takhtjamshid.ir' => [Role::OWNER_SLUG],
            'supervisor@takhtjamshid.ir' => [Role::MANAGER_SLUG],
            'sales@takhtjamshid.ir' => [Role::EMPLOYEE_SLUG],
            'admin@takhtjamshid.ir' => [Role::EMPLOYEE_SLUG],
            'crm@takhtjamshid.ir' => [Role::EMPLOYEE_SLUG],
            'warehouse@takhtjamshid.ir' => [Role::EMPLOYEE_SLUG],
            'accounting@takhtjamshid.ir' => [Role::EMPLOYEE_SLUG, Role::ACCOUNTANT_SLUG],
        ];

        foreach ($roleMap as $email => $slugs) {
            if (! isset($userModels[$email])) {
                continue;
            }

            $ids = collect($slugs)
                ->map(fn (string $slug) => $roleIds[$slug] ?? null)
                ->filter()
                ->values()
                ->all();

            if ($ids) {
                $userModels[$email]->syncRoles($ids);
            }
        }
    }
}
