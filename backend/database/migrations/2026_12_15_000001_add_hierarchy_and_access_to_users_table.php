<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('manager_id')->nullable()->after('department_id')->constrained('users')->nullOnDelete();
            $table->json('section_access')->nullable()->after('is_active');
            $table->boolean('can_report_direct')->default(false)->after('section_access');
        });

        // Sync legacy departments only on an already-seeded database (fresh databases are handled by seeders)
        if (DB::table('departments')->count() === 0) {
            return;
        }

        $now = now();

        if (DB::table('departments')->where('slug', 'admin')->exists() && ! DB::table('departments')->where('slug', 'online-sales')->exists()) {
            DB::table('departments')->where('slug', 'admin')->update([
                'slug' => 'online-sales',
                'name' => 'فروش آنلاین',
                'description' => 'فروش آنلاین، دایرکت، چت، سفارش و محتوای پیج',
                'sort_order' => 3,
                'updated_at' => $now,
            ]);
        }

        if (DB::table('departments')->where('slug', 'management')->exists()) {
            DB::table('departments')->where('slug', 'management')->update([
                'name' => 'مدیریت',
                'description' => 'مدیرعامل و راهبری سازمان',
                'sort_order' => 1,
                'updated_at' => $now,
            ]);
        }

        if (! DB::table('departments')->where('slug', 'crm')->exists()) {
            DB::table('departments')->insert([
                'name' => 'CRM',
                'slug' => 'crm',
                'description' => 'پشتیبانی هر دو کانال فروش حضوری و آنلاین',
                'sort_order' => 4,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        if (DB::table('departments')->where('slug', 'warehouse')->exists()) {
            DB::table('departments')->where('slug', 'warehouse')->update([
                'description' => 'بسته‌بندی و ارسال سفارش‌های آنلاین و کنترل موجودی',
                'sort_order' => 5,
                'updated_at' => $now,
            ]);
        }

        if (DB::table('departments')->where('slug', 'accounting')->exists()) {
            DB::table('departments')->where('slug', 'accounting')->update([
                'description' => 'فاکتورها، تسویه‌ها و گزارش‌های مالی',
                'sort_order' => 6,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('manager_id');
            $table->dropColumn(['section_access', 'can_report_direct']);
        });
    }
};
