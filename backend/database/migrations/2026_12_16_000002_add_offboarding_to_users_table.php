<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->timestamp('left_at')->nullable()->after('can_report_direct')->index();
            $table->foreignId('offboarded_by_id')->nullable()->after('left_at')->constrained('users')->nullOnDelete();
            $table->string('offboard_note', 255)->nullable()->after('offboarded_by_id');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('offboarded_by_id');
            $table->dropColumn(['left_at', 'offboard_note']);
        });
    }
};
