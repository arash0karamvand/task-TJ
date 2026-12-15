<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', function (Blueprint $table) {
            $table->softDeletes();
            $table->timestamp('delegated_at')->nullable()->after('completed_at');
            $table->foreignId('delegated_by_id')->nullable()->after('delegated_at')->constrained('users')->nullOnDelete();
            $table->foreignId('delegated_to_id')->nullable()->after('delegated_by_id')->constrained('users')->nullOnDelete();
            $table->foreignId('delegated_from_task_id')->nullable()->after('delegated_to_id')->constrained('tasks')->nullOnDelete();
        });

        Schema::create('task_shares', function (Blueprint $table) {
            $table->id();
            $table->foreignId('task_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('shared_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['task_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('task_shares');

        Schema::table('tasks', function (Blueprint $table) {
            $table->dropConstrainedForeignId('delegated_from_task_id');
            $table->dropConstrainedForeignId('delegated_to_id');
            $table->dropConstrainedForeignId('delegated_by_id');
            $table->dropColumn(['deleted_at', 'delegated_at']);
        });
    }
};
