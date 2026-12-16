<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('daily_task_templates', function (Blueprint $table) {
            $table->id();
            $table->string('title', 180);
            $table->text('description')->nullable();
            $table->foreignId('department_id')->nullable()->constrained()->nullOnDelete();
            $table->string('priority', 20)->default('medium');
            $table->boolean('is_active')->default(true);
            $table->string('recurrence', 20)->default('daily'); // daily | weekly | monthly
            $table->json('weekdays')->nullable(); // 0=Sunday .. 6=Saturday
            $table->unsignedTinyInteger('day_of_month')->nullable();
            $table->string('assignee_mode', 20)->default('fixed'); // fixed | rotation
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->foreignId('created_by_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();

            $table->index(['is_active', 'recurrence']);
        });

        Schema::create('daily_task_template_user', function (Blueprint $table) {
            $table->id();
            $table->foreignId('daily_task_template_id')->constrained('daily_task_templates')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('sort_order')->default(0);
            $table->unique(['daily_task_template_id', 'user_id'], 'daily_task_template_user_unique');
        });

        Schema::create('daily_task_occurrences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('daily_task_template_id')->constrained('daily_task_templates')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('due_date');
            $table->string('status', 20)->default('pending'); // pending | done | skipped
            $table->timestamp('completed_at')->nullable();
            $table->foreignId('completed_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('note')->nullable();
            $table->timestamps();

            $table->unique(['daily_task_template_id', 'user_id', 'due_date'], 'daily_task_occurrence_unique');
            $table->index(['due_date', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('daily_task_occurrences');
        Schema::dropIfExists('daily_task_template_user');
        Schema::dropIfExists('daily_task_templates');
    }
};
