<?php

declare(strict_types=1);

use App\Enums\LoginActivity\EndReasonEnum;
use App\Enums\LoginActivity\MethodEnum;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One row per admitted login: when, how, from which IP, place and browser,
 * and how it ended. Which sessions are open NOW is never read from here: the
 * framework's `sessions` table is the only truth for that.
 *
 * No softDeletes: old rows are pruned (LoginActivity::prunable()). The user
 * FK cascades: this is personal data and goes with the account.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('login_activities', function (Blueprint $table) {
            $table->ondaKeys();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            // sha256 of the session id, never the id itself (it is a credential).
            $table->char('session_hash', 64);
            $table->unsignedTinyInteger('method')->comment(MethodEnum::dbComment());
            $table->string('ip_address', 45)->nullable();
            $table->char('country_code', 2)->nullable();
            $table->string('city', 120)->nullable();
            $table->string('user_agent', 500)->nullable();
            $table->unsignedTinyInteger('end_reason')->nullable()->comment(EndReasonEnum::dbComment());
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();

            // The history of one account, newest first.
            $table->index(['user_id', 'id']);
            // The login behind an open session.
            $table->index('session_hash');
            // Pruning by age.
            $table->index('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('login_activities');
    }
};
