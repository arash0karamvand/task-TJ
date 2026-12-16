<?php

namespace Database\Seeders;

use App\Models\Department;
use App\Models\TicketDomain;
use Illuminate\Database\Seeder;

class TicketDomainSeeder extends Seeder
{
    public function run(): void
    {
        $domain = TicketDomain::query()->firstOrCreate(
            ['slug' => 'all'],
            [
                'name' => 'همه دپارتمان‌ها و کاربران',
                'description' => 'ارسال به همهٔ دپارتمان‌ها و کاربران فعال (قابل تخصیص به نقش یا کاربر)',
                'allow_all' => true,
                'is_active' => true,
                'sort_order' => 100,
            ]
        );

        if ($domain->departments()->count() === 0) {
            $domain->departments()->sync(Department::query()->pluck('id')->all());
        }
    }
}
