<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Offline IP ranges, filled by `onda:ip-locations:import`, so no user IP is
 * ever sent to a geolocation service. Bounds are 32 hex digits (IPv4 as
 * ::ffff:a.b.c.d), which sort as text in address order on every database.
 * Replaceable reference data: no uuid, no timestamps, no softDeletes.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ip_locations', function (Blueprint $table) {
            $table->id();
            $table->char('range_start', 32)->unique();
            $table->char('range_end', 32);
            $table->char('country_code', 2);
            $table->string('city', 120)->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ip_locations');
    }
};
