<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('departments', function (Blueprint $table) {
            $table->boolean('is_high_priority')->default(false)->after('sort_order');
        });

        Schema::table('tickets', function (Blueprint $table) {
            $table->string('code', 20)->nullable()->after('id');
            $table->string('scope', 20)->default('selected')->after('priority');
            $table->date('due_date')->nullable()->after('scope');
        });

        foreach (DB::table('tickets')->orderBy('id')->pluck('id') as $id) {
            DB::table('tickets')->where('id', $id)->update([
                'code' => 'TK-'.str_pad((string) $id, 6, '0', STR_PAD_LEFT),
            ]);
        }

        Schema::table('tickets', function (Blueprint $table) {
            $table->unique('code');
        });

        Schema::create('ticket_domains', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120);
            $table->string('slug', 120)->unique();
            $table->string('description', 255)->nullable();
            $table->boolean('allow_all')->default(false);
            $table->boolean('is_active')->default(true);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('ticket_domain_departments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_domain_id')->constrained('ticket_domains')->cascadeOnDelete();
            $table->foreignId('department_id')->constrained()->cascadeOnDelete();
            $table->unique(['ticket_domain_id', 'department_id'], 'ticket_domain_department_unique');
        });

        Schema::create('ticket_domain_roles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_domain_id')->constrained('ticket_domains')->cascadeOnDelete();
            $table->foreignId('role_id')->constrained()->cascadeOnDelete();
            $table->unique(['ticket_domain_id', 'role_id'], 'ticket_domain_role_unique');
        });

        Schema::create('ticket_domain_users', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_domain_id')->constrained('ticket_domains')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->unique(['ticket_domain_id', 'user_id'], 'ticket_domain_user_unique');
        });

        Schema::create('ticket_attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained()->cascadeOnDelete();
            $table->foreignId('ticket_reply_id')->nullable()->constrained('ticket_replies')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('original_name', 255);
            $table->string('path', 500);
            $table->string('mime_type', 150)->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->timestamps();

            $table->index(['ticket_id', 'ticket_reply_id']);
        });

        Schema::create('ticket_transfers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained()->cascadeOnDelete();
            $table->foreignId('from_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('to_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('to_department_id')->nullable()->constrained('departments')->nullOnDelete();
            $table->boolean('to_all')->default(false);
            $table->text('note')->nullable();
            $table->timestamps();
        });

        Schema::create('ticket_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('type', 40);
            $table->string('description', 255)->nullable();
            $table->json('payload')->nullable();
            $table->timestamps();

            $table->index(['ticket_id', 'created_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ticket_events');
        Schema::dropIfExists('ticket_transfers');
        Schema::dropIfExists('ticket_attachments');
        Schema::dropIfExists('ticket_domain_users');
        Schema::dropIfExists('ticket_domain_roles');
        Schema::dropIfExists('ticket_domain_departments');
        Schema::dropIfExists('ticket_domains');

        Schema::table('tickets', function (Blueprint $table) {
            $table->dropUnique(['code']);
            $table->dropColumn(['code', 'scope', 'due_date']);
        });

        Schema::table('departments', function (Blueprint $table) {
            $table->dropColumn('is_high_priority');
        });
    }
};
