<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $role = DB::table('roles')->where('slug', 'employee')->first();

        if (! $role) {
            return;
        }

        $permissions = json_decode($role->permissions ?? '[]', true) ?: [];

        if (! in_array('tickets', $permissions, true)) {
            $permissions[] = 'tickets';
        }

        DB::table('roles')->where('id', $role->id)->update([
            'permissions' => json_encode(array_values(array_unique($permissions)), JSON_UNESCAPED_UNICODE),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        // Permissions changes are intentionally not reverted.
    }
};
