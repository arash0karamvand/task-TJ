<?php

namespace Database\Seeders;

use App\Models\Department;
use Illuminate\Database\Seeder;

class DepartmentSeeder extends Seeder
{
    public function run(): void
    {
        $departments = [
            [
                'name' => 'مدیریت',
                'slug' => 'management',
                'description' => 'مدیرعامل و راهبری سازمان',
                'sort_order' => 1,
            ],
            [
                'name' => 'فروش حضوری',
                'slug' => 'sales',
                'description' => 'مدیر فروش حضوری و کارشناس فروش حضوری',
                'sort_order' => 2,
            ],
            [
                'name' => 'فروش آنلاین',
                'slug' => 'online-sales',
                'description' => 'فروش آنلاین، دایرکت، چت، سفارش و محتوای پیج',
                'sort_order' => 3,
            ],
            [
                'name' => 'CRM',
                'slug' => 'crm',
                'description' => 'پشتیبانی هر دو کانال فروش حضوری و آنلاین',
                'sort_order' => 4,
            ],
            [
                'name' => 'انبار',
                'slug' => 'warehouse',
                'description' => 'بسته‌بندی و ارسال سفارش‌های آنلاین و کنترل موجودی',
                'sort_order' => 5,
            ],
            [
                'name' => 'حسابداری',
                'slug' => 'accounting',
                'description' => 'فاکتورها، تسویه‌ها و گزارش‌های مالی',
                'sort_order' => 6,
            ],
        ];

        foreach ($departments as $department) {
            Department::query()->updateOrCreate(
                ['slug' => $department['slug']],
                $department
            );
        }
    }
}
