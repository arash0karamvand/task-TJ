<?php

namespace App\Console\Commands;

use App\Models\Department;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\DepartmentSeeder;
use Database\Seeders\RoleSeeder;
use Database\Seeders\TicketDomainSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

class InitProductionCommand extends Command
{
    protected $signature = 'app:init-production
        {--name= : نام مدیرعامل}
        {--email= : ایمیل مدیرعامل}
        {--password= : رمز عبور مدیرعامل}';

    protected $description = 'راه‌اندازی اولیهٔ محیط اجرا: نقش‌های سیستمی، دپارتمان‌ها و تک‌حساب مدیرعامل (بدون هیچ دادهٔ نمونه)';

    public function handle(): int
    {
        $name = (string) ($this->option('name') ?: (getenv('INITIAL_OWNER_NAME') ?: 'مدیرعامل'));
        $email = (string) ($this->option('email') ?: getenv('INITIAL_OWNER_EMAIL'));
        $password = (string) ($this->option('password') ?: getenv('INITIAL_OWNER_PASSWORD'));

        $validator = Validator::make(
            ['name' => $name, 'email' => $email, 'password' => $password],
            [
                'name' => ['required', 'string', 'max:120'],
                'email' => ['required', 'string', 'email', 'max:190'],
                'password' => ['required', 'string', 'min:8', 'max:100'],
            ]
        );

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::FAILURE;
        }

        // Base structure only (no demo users/tasks)
        $this->call('db:seed', ['--class' => RoleSeeder::class, '--force' => true]);
        $this->call('db:seed', ['--class' => DepartmentSeeder::class, '--force' => true]);
        $this->call('db:seed', ['--class' => TicketDomainSeeder::class, '--force' => true]);

        $ownerRole = Role::query()->where('slug', Role::OWNER_SLUG)->firstOrFail();
        $management = Department::query()->where('slug', 'management')->first();

        $existingOwner = User::query()->where('role', User::ROLE_OWNER)->first();
        $emailOwner = User::query()->where('email', $email)->first();

        if ($emailOwner && $existingOwner && (int) $emailOwner->id !== (int) $existingOwner->id) {
            $this->error('این ایمیل قبلاً برای کاربر دیگری ثبت شده است.');

            return self::FAILURE;
        }

        if (! $existingOwner && $emailOwner) {
            $this->error('این ایمیل قبلاً برای کاربر دیگری ثبت شده است.');

            return self::FAILURE;
        }

        $owner = $existingOwner ?: new User();
        $isNew = ! $existingOwner;

        $owner->fill([
            'name' => $name,
            'email' => $email,
            'password' => $password,
            'role' => User::ROLE_OWNER,
            'department_id' => $management?->id,
            'manager_id' => null,
            'job_title' => $owner->job_title ?: 'مدیرعامل / مالک',
            'is_active' => true,
            'section_access' => null,
            'can_report_direct' => false,
            'left_at' => null,
            'offboarded_by_id' => null,
            'offboard_note' => null,
        ]);

        if ($isNew) {
            $owner->email_verified_at = now();
        }

        $owner->save();
        $owner->syncRoles([$ownerRole->id]);

        $this->info('Production base initialized successfully.');
        $this->line('Owner account: ' . $owner->email);

        return self::SUCCESS;
    }
}
