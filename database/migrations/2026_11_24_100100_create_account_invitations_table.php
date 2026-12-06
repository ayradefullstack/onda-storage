<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * One-time invitation to set a password, issued to a newly created staff
 * account. Only the sha256 of the token is stored; the token itself exists
 * in the mail alone.
 *
 * No softDeletes: short-lived (expiry is its lifecycle) and a trashed token
 * must never redeem. Revoking sets `revoked_at`; the durable evidence lives in
 * `account_audit_logs`.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('account_invitations', function (Blueprint $table) {
            $table->ondaKeys();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->char('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('redeemed_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            // The open invitation of a user (resend, "pending" badge).
            $table->index(['user_id', 'redeemed_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('account_invitations');
    }
};
