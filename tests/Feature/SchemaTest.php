<?php

declare(strict_types=1);

use App\Enums\User\DashboardBackgroundModeEnum;
use App\Models\AccountAuditLog;
use App\Models\AccountInvitation;
use App\Models\Commune;
use App\Models\ConsultationAsset;
use App\Models\Country;
use App\Models\FileAccessLog;
use App\Models\MediaConsultation;
use App\Models\MediaFile;
use App\Models\MediaFileReview;
use App\Models\MediaVariant;
use App\Models\Oeuvre;
use App\Models\OeuvreReview;
use App\Models\StorageQuota;
use App\Models\UploadSession;
use App\Models\User;
use App\Models\Wilaya;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Schema;

dataset('vault_models', [
    'Oeuvre' => [Oeuvre::class],
    'MediaFile' => [MediaFile::class],
    'UploadSession' => [UploadSession::class],
    'MediaVariant' => [MediaVariant::class],
    'FileAccessLog' => [FileAccessLog::class],
    'StorageQuota' => [StorageQuota::class],
]);

test('every vault model persists via its factory', function (string $modelClass) {
    /** @var Model $model */
    $model = $modelClass::factory()->create();

    expect($model->exists)->toBeTrue()
        ->and($modelClass::query()->find($model->getKey()))->not->toBeNull();
})->with('vault_models');

test('upload_sessions has no deleted_at column and does not use SoftDeletes', function () {
    expect(Schema::hasColumn('upload_sessions', 'deleted_at'))->toBeFalse()
        ->and(in_array(SoftDeletes::class, class_uses_recursive(UploadSession::class), true))->toBeFalse();
});

test('file_access_logs has no deleted_at column and does not use SoftDeletes', function () {
    expect(Schema::hasColumn('file_access_logs', 'deleted_at'))->toBeFalse()
        ->and(in_array(SoftDeletes::class, class_uses_recursive(FileAccessLog::class), true))->toBeFalse();
});

test('consultation tables carry no deleted_at and their models do not use SoftDeletes', function (string $table, string $modelClass) {
    expect(Schema::hasColumn($table, 'deleted_at'))->toBeFalse()
        ->and(in_array(SoftDeletes::class, class_uses_recursive($modelClass), true))->toBeFalse();
})->with([
    'media_consultations' => ['media_consultations', MediaConsultation::class],
    'consultation_assets' => ['consultation_assets', ConsultationAsset::class],
]);

test('oeuvre_reviews is append-only: no deleted_at, no SoftDeletes, no updated_at', function () {
    expect(Schema::hasColumn('oeuvre_reviews', 'deleted_at'))->toBeFalse()
        ->and(Schema::hasColumn('oeuvre_reviews', 'updated_at'))->toBeFalse()
        ->and(in_array(SoftDeletes::class, class_uses_recursive(OeuvreReview::class), true))->toBeFalse();

    // Written once: the model must not even try to stamp an update.
    $review = OeuvreReview::factory()->create();

    expect($review->updated_at)->toBeNull();
});

test('account_audit_logs is append-only: no deleted_at, no SoftDeletes, no updated_at', function () {
    expect(Schema::hasColumn('account_audit_logs', 'deleted_at'))->toBeFalse()
        ->and(Schema::hasColumn('account_audit_logs', 'updated_at'))->toBeFalse()
        ->and(in_array(SoftDeletes::class, class_uses_recursive(AccountAuditLog::class), true))->toBeFalse();
});

test('account_invitations carries no deleted_at and its model does not use SoftDeletes', function () {
    expect(Schema::hasColumn('account_invitations', 'deleted_at'))->toBeFalse()
        ->and(in_array(SoftDeletes::class, class_uses_recursive(AccountInvitation::class), true))->toBeFalse();
});

test('notifications is framework infrastructure and carries no deleted_at', function () {
    expect(Schema::hasColumn('notifications', 'deleted_at'))->toBeFalse();
});

test('users carries the dashboard background columns, defaulting to the 3D scene', function () {
    expect(Schema::hasColumns('users', ['dashboard_background_mode', 'dashboard_background_path']))->toBeTrue();

    $user = User::factory()->create()->fresh();

    expect($user->dashboard_background_mode)->toBe(DashboardBackgroundModeEnum::ONDA3D)
        ->and($user->getRawOriginal('dashboard_background_mode'))->toBe(1)
        ->and($user->dashboard_background_path)->toBeNull();

    $user->delete();

    expect($user->trashed())->toBeTrue();
});

dataset('soft_deletable_tables', [
    'users' => ['users', User::class],
    'oeuvres' => ['oeuvres', Oeuvre::class],
    'media_files' => ['media_files', MediaFile::class],
    'countries' => ['countries', Country::class],
    'wilayas' => ['wilayas', Wilaya::class],
    'communes' => ['communes', Commune::class],
]);

test('soft-deletable tables have both the deleted_at column and the SoftDeletes trait', function (string $table, string $modelClass) {
    expect(Schema::hasColumn($table, 'deleted_at'))->toBeTrue()
        ->and(in_array(SoftDeletes::class, class_uses_recursive($modelClass), true))->toBeTrue();
})->with('soft_deletable_tables');

test('media_variants and storage_quotas models do not use SoftDeletes', function (string $modelClass) {
    expect(in_array(SoftDeletes::class, class_uses_recursive($modelClass), true))->toBeFalse();
})->with([
    'MediaVariant' => [MediaVariant::class],
    'StorageQuota' => [StorageQuota::class],
]);

// See the soft-delete classification table in CLAUDE.md before changing this list.
test('deleted_at exists on exactly the classified soft-deletable tables', function () {
    $tablesWithDeletedAt = collect(Schema::getTables())
        ->pluck('name')
        ->filter(fn (string $table): bool => Schema::hasColumn($table, 'deleted_at'))
        ->sort()
        ->values()
        ->all();

    expect($tablesWithDeletedAt)->toBe([
        'college_oeuvre_files', 'communes', 'countries', 'media_files', 'oeuvres',
        'register_role_auteurs', 'register_type_colleges', 'register_type_members', 'register_types',
        'type_gestions', 'users', 'wilayas',
    ]);
});

test('file_access_logs has no updated_at column usage', function () {
    $log = FileAccessLog::factory()->create();

    expect($log->updated_at)->toBeNull();
});

test('two media_files rows can share one sha256_plain', function () {
    $hash = hash('sha256', 'identical-bytes');

    $first = MediaFile::factory()->create(['sha256_plain' => $hash]);
    $second = MediaFile::factory()->create(['sha256_plain' => $hash]);

    expect(MediaFile::where('sha256_plain', $hash)->count())->toBe(2)
        ->and($first->id)->not->toBe($second->id);
});

test('soft-deleting a media file keeps it in the quota sum until purged_at is set', function () {
    $mediaFile = MediaFile::factory()->create(['size_bytes' => 1_000_000, 'purged_at' => null]);

    $mediaFile->delete();

    expect($mediaFile->trashed())->toBeTrue();

    $quotaSum = MediaFile::withTrashed()->whereNull('purged_at')->sum('size_bytes');
    expect($quotaSum)->toBe(1_000_000);

    $mediaFile->forceFill(['purged_at' => now()])->save();

    $quotaSumAfterPurge = MediaFile::withTrashed()->whereNull('purged_at')->sum('size_bytes');
    expect($quotaSumAfterPurge)->toBe(0);
});

test('queue retry_after is set to 3600 to survive a long-running vault job', function () {
    expect(config('queue.connections.database.retry_after'))->toBe(3600);
});

test('storage_quotas.user_id is unique', function () {
    $quota = StorageQuota::factory()->create();

    expect(fn () => StorageQuota::factory()->create(['user_id' => $quota->user_id]))
        ->toThrow(QueryException::class);
});

test('media_file_reviews is append-only history: no deleted_at, no SoftDeletes', function () {
    expect(Schema::hasTable('media_file_reviews'))->toBeTrue()
        ->and(Schema::hasColumn('media_file_reviews', 'deleted_at'))->toBeFalse()
        ->and(in_array(SoftDeletes::class, class_uses_recursive(MediaFileReview::class), true))->toBeFalse()
        ->and(Schema::getColumnListing('media_file_reviews'))->toEqualCanonicalizing([
            'id', 'uuid', 'media_file_id', 'oeuvre_id', 'reviewer_id', 'reason', 'from_status', 'to_status',
            'was_consulted', 'decided_at', 'created_at', 'updated_at',
        ])
        ->and(Schema::hasColumns('media_files', ['review_status', 'reviewed_by', 'reviewed_at', 'review_reason']))->toBeTrue();
});
