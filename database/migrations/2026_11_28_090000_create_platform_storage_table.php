<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * ONDA's own storage meter: ONE row (id = 1) holding the capacity allocated
 * to ONDA and the last COMPLETE usage measurement.
 *
 * The capacity is written by the settings page, the measurement columns by
 * `onda:storage:measure`; each writer updates only its own columns. A failed
 * or partial measurement writes nothing, so the four measurement columns are
 * either all null (never measured) or all describe one run. No soft deletes:
 * configuration plus a regenerable measurement.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('platform_storage', function (Blueprint $table) {
            $table->ondaKeys();

            // Bytes, 64-bit: 20 TB and far beyond.
            $table->unsignedBigInteger('capacity_bytes')->nullable();

            $table->unsignedBigInteger('database_bytes')->nullable();
            $table->unsignedBigInteger('application_bytes')->nullable();
            $table->unsignedBigInteger('files_bytes')->nullable();
            $table->timestamp('measured_at')->nullable();

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_storage');
    }
};
