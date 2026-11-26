<?php

declare(strict_types=1);

use App\Enums\MediaFile\ReviewStatusEnum;
use App\Enums\MediaFile\StatusEnum as MediaFileStatus;
use App\Enums\Oeuvre\StatusEnum as OeuvreStatus;
use App\Models\MediaFile;
use App\Models\Oeuvre;
use App\Models\User;
use App\Services\Access\Permission;
use App\Services\Access\RoleName;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;

/** An admin whose powers are exactly the given direct grants (none = zero grants). */
function accAdmin(Permission|string ...$keys): User
{
    $factory = User::factory()->staff(RoleName::Admin);

    if ($keys !== []) {
        $factory = $factory->withPermissions(...$keys);
    }

    return $factory->create();
}

function accAuthor(): User
{
    return User::factory()->withRole('author')->create();
}

function accOeuvre(
    User $author,
    OeuvreStatus $status = OeuvreStatus::SUBMITTED,
    ?User $holder = null,
    ReviewStatusEnum $fileReview = ReviewStatusEnum::PENDING,
): Oeuvre {
    $oeuvre = Oeuvre::factory()->create([
        'author_id' => $author->id,
        'status' => $status,
        'submitted_at' => $status === OeuvreStatus::DRAFT ? null : now(),
        'reviewed_by' => $holder?->id,
        'reviewed_at' => $holder === null ? null : now(),
        'registered_at' => $status === OeuvreStatus::REGISTERED ? now() : null,
    ]);

    MediaFile::factory()->create([
        'oeuvre_id' => $oeuvre->id,
        'uploaded_by' => $author->id,
        'status' => MediaFileStatus::READY,
        'review_status' => $fileReview,
    ]);

    return $oeuvre;
}

/** Fresh model, so a grant made since the last request is read like a new request would. */
function accFresh(User $user): User
{
    return User::query()->findOrFail($user->id);
}

/** @return array<string, mixed> the shared + page props of an Inertia response */
function accProps(TestResponse $response): array
{
    $props = [];

    $response->assertOk()->assertInertia(function (Assert $page) use (&$props): void {
        $props = $page->toArray()['props'];
    });

    return $props;
}

/** @return list<string> */
function accStandardKeys(): array
{
    return array_map(fn (Permission $p): string => $p->value, Permission::standard());
}

/** @return array<string, mixed> */
function accStorePayload(array $overrides = []): array
{
    return array_merge([
        'first_name' => 'Nadia',
        'last_name' => 'Benali',
        'email' => 'nadia.benali@example.test',
        'grant' => [],
    ], $overrides);
}

/** Direct grants of a user, read from the pivot (not the cache), sorted. */
function accDirect(User $user): array
{
    return $user->fresh()->permissions()->pluck('name')->sort()->values()->all();
}

/** The session flag that satisfies `password.confirm`. */
function accConfirmed(): array
{
    return ['auth.password_confirmed_at' => time()];
}
