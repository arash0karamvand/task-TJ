<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $now = now();

        if (DB::table('departments')->where('slug', 'online-admin')->exists()) {
            DB::table('departments')->where('slug', 'online-admin')->update([
                'slug' => 'online-sales',
                'name' => 'فروش آنلاین',
                'description' => 'فروش آنلاین، دایرکت، چت، سفارش و محتوای پیج',
                'sort_order' => 3,
                'updated_at' => $now,
            ]);
        } elseif (DB::table('departments')->where('slug', 'online-sales')->exists()) {
            DB::table('departments')->where('slug', 'online-sales')->update([
                'name' => 'فروش آنلاین',
                'description' => 'فروش آنلاین، دایرکت، چت، سفارش و محتوای پیج',
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        // Renaming back is intentionally avoided to prevent slug collisions on rollback.
    }
};
