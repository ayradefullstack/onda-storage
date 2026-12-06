<?php

use App\Enums\User\DashboardBackgroundModeEnum;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // The default backfills every existing account. No index: both
            // columns are only ever read through the primary key.
            $table->unsignedTinyInteger('dashboard_background_mode')
                ->default(DashboardBackgroundModeEnum::ONDA3D->value)
                ->comment(DashboardBackgroundModeEnum::dbComment())
                ->after('phone');
            // Server-generated path on the private `wallpapers` disk.
            $table->string('dashboard_background_path', 255)->nullable()->after('dashboard_background_mode');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['dashboard_background_mode', 'dashboard_background_path']);
        });
    }
};
