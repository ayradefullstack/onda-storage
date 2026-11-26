<?php

declare(strict_types=1);

use App\Enums\AccountAuditLog\ActionEnum;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Append-only, hash-chained trail of every change to a staff account:
 * creation, profile edits, permission grants/revocations, invitations.
 *
 * No softDeletes (a deleted_at would let an actor hide their own change) and
 * no updated_at (a row is written once). `prev_hash` is UNIQUE: two writers
 * that read the same chain tail cannot both insert, so a fork is impossible
 * (the loser retries once). Genesis row: prev_hash = 64 zeros.
 *
 * Both user FKs are restrictOnDelete: `users` is soft-deleted, and a hard
 * delete that would orphan audit evidence must fail loudly.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('account_audit_logs', function (Blueprint $table) {
            $table->ondaKeys();
            // null = CLI / system (onda:staff:provision).
            $table->foreignId('actor_id')->nullable()->constrained('users')->restrictOnDelete();
            $table->foreignId('target_id')->constrained('users')->restrictOnDelete();
            // Hashed into row_hash as its KEY (ActionEnum).
            $table->unsignedTinyInteger('action')
                ->comment(ActionEnum::dbComment());
            $table->string('ip_address', 45)->nullable();
            $table->char('prev_hash', 64)->unique();
            $table->char('row_hash', 64);
            // Role names at the time of the change.
            $table->json('actor_roles');
            $table->json('target_roles');
            // {granted?:[], revoked?:[], fields?:[], names?:{before,after}}
            $table->json('changes');
            $table->timestamp('created_at')->useCurrent();

            // History of one account, in order.
            $table->index(['target_id', 'id']);
            // What one actor did, in order.
            $table->index(['actor_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('account_audit_logs');
    }
};
