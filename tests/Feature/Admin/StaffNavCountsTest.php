<?php

declare(strict_types=1);

use App\Enums\Oeuvre\StatusEnum as OeuvreStatus;
use App\Enums\Referentiel\StatusEnum as ReferentielStatus;
use App\Models\CollegeOeuvreFile;
use App\Models\Oeuvre;
use App\Models\RegisterType;
use App\Models\RegisterTypeCollege;
use App\Models\RegisterTypeMember;
use App\Models\TypeGestion;
use App\Models\User;
use App\Services\Access\Permission;
use App\Services\Access\RoleName;
use Database\Seeders\CollegeOeuvreFileSeeder;
use Database\Seeders\MembershipTypeSeeder;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\PermissionRegistrar;

/**
 * The sidebar badges (`navCounts`): each one is the unfiltered default total
 * of the list it opens, exists only for an account that may open that list,
 * and travels with every staff response, partial reloads included.
 */
const NAV_LISTS = [
    'authors' => [Permission::AUTHORS_LIST, 'admin.authors.index', 'authors.total'],
    'oeuvres' => [Permission::OEUVRE_LIST, 'admin.oeuvres.index', 'oeuvres.total'],
    'types' => [Permission::REFERENTIEL_TYPES_LIST, 'admin.referentiel.types', 'rows.total'],
    'gestions' => [Permission::REFERENTIEL_GESTIONS_LIST, 'admin.referentiel.gestions', 'rows.total'],
    'colleges' => [Permission::REFERENTIEL_COLLEGES_LIST, 'admin.referentiel.colleges', 'rows.total'],
    'membres' => [Permission::REFERENTIEL_MEMBERS_LIST, 'admin.referentiel.membres', 'rows.total'],
    'documents' => [Permission::REFERENTIEL_DOCUMENTS_LIST, 'admin.referentiel.documents', 'rows.total'],
];

beforeEach(function () {
    $this->seed([MembershipTypeSeeder::class, CollegeOeuvreFileSeeder::class]);
});

/**
 * Rows every rule has to get right: staff who also hold the author role, a
 * deleted author, drafts, a deleted work, retired and deleted reference rows.
 */
function navData(): void
{
    $authors = User::factory()->withRole('author')->count(3)->create();
    User::factory()->staff(RoleName::Admin)->withRole('author')->create();
    User::factory()->withRole('author')->create()->delete();

    $author = $authors->first();
    foreach ([OeuvreStatus::SUBMITTED, OeuvreStatus::UNDER_REVIEW, OeuvreStatus::REGISTERED, OeuvreStatus::REJECTED] as $status) {
        Oeuvre::factory()->create(['author_id' => $author->id, 'status' => $status, 'submitted_at' => now()]);
    }
    Oeuvre::factory()->count(2)->create(['author_id' => $author->id]);
    Oeuvre::factory()->submitted()->create(['author_id' => $author->id])->delete();

    RegisterType::query()->firstOrFail()->update(['status' => ReferentielStatus::INACTIVE]);
    RegisterTypeCollege::query()->firstOrFail()->update(['is_disabled' => true]);
    CollegeOeuvreFile::query()->firstOrFail()->delete();
}

/** @return array<string, int> what each key must show for the rows of navData() */
function navExpected(): array
{
    return [
        'authors' => 3,
        'oeuvres' => 4,
        'types' => RegisterType::query()->count(),
        'gestions' => TypeGestion::query()->count(),
        'colleges' => RegisterTypeCollege::query()->count(),
        'membres' => RegisterTypeMember::query()->count(),
        'documents' => CollegeOeuvreFile::query()->count(),
    ];
}

/** @return array<string, mixed> the headers of an Inertia partial reload */
function navPartialHeaders(string $url, string $component, string $only): array
{
    $version = test()->get($url)->viewData('page')['version'];

    return [
        'X-Requested-With' => 'XMLHttpRequest',
        'X-Inertia' => 'true',
        'X-Inertia-Version' => (string) $version,
        'X-Inertia-Partial-Component' => $component,
        'X-Inertia-Partial-Data' => $only,
    ];
}

test('every badge equals the default total of its list, for each staff role', function (string $role) {
    navData();
    $viewer = match ($role) {
        'admin' => User::factory()->businessAdmin()->create(),
        'super_admin' => User::factory()->superAdmin()->create(),
        'developer' => User::factory()->developer()->create(),
    };

    foreach (NAV_LISTS as $key => [, $route, $total]) {
        $this->actingAs($viewer)->get(route($route))
            ->assertInertia(fn (Assert $page) => $page
                ->where('navCounts', navExpected())
                ->where($total, navExpected()[$key]));
    }
})->with(['admin', 'super_admin', 'developer']);

test('search, filters and pagination do not move the sidebar totals', function () {
    navData();
    $viewer = User::factory()->superAdmin()->create();

    $filtered = [
        route('admin.authors.index', ['search' => 'nobody-by-this-name', 'per_page' => 10, 'page' => 3]),
        route('admin.oeuvres.index', ['status' => 'draft']),
        route('admin.oeuvres.index', ['status' => 'registered', 'search' => 'zzz', 'page' => 2]),
        route('admin.referentiel.colleges', ['search' => 'MUSIQUE']),
        route('admin.referentiel.documents', ['needs_review' => 1, 'per_page' => 10, 'page' => 2]),
    ];

    foreach ($filtered as $url) {
        $this->actingAs($viewer)->get($url)
            ->assertInertia(fn (Assert $page) => $page->where('navCounts', navExpected()));
    }
});

test('a staff page outside the lists carries the counts on its first render', function (string $route) {
    navData();

    $this->actingAs(User::factory()->superAdmin()->create())->get(route($route))
        ->assertInertia(fn (Assert $page) => $page->where('navCounts', navExpected()));
})->with(['admin.dashboard', 'profile.edit', 'appearance.edit']);

test('a limited admin receives only the counts of the lists it may open', function (string $key) {
    navData();
    $viewer = User::factory()->staff(RoleName::Admin)->withPermissions(NAV_LISTS[$key][0])->create();

    $this->actingAs($viewer)->get(route('admin.dashboard'))
        ->assertInertia(fn (Assert $page) => $page->where('navCounts', [$key => navExpected()[$key]]));
})->with(array_keys(NAV_LISTS));

test('a zero-grant admin receives no count', function () {
    navData();

    $this->actingAs(User::factory()->staff(RoleName::Admin)->create())->get(route('admin.dashboard'))
        ->assertInertia(fn (Assert $page) => $page->where('navCounts', []));
});

test('an author, a guest and an account without a role get no count key at all', function () {
    navData();

    $this->get(route('login'))->assertInertia(fn (Assert $page) => $page->missing('navCounts'));

    $author = User::factory()->withRole('author')->create();
    foreach (['author.dashboard', 'oeuvres.index', 'profile.edit'] as $route) {
        $this->actingAs($author)->get(route($route))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page->missing('navCounts'));
    }

    $this->actingAs(User::factory()->create())->get(route('profile.edit'))
        ->assertInertia(fn (Assert $page) => $page->missing('navCounts'));
});

test('an unverified staff account, which can open no list, receives no count', function () {
    navData();
    $viewer = User::factory()->superAdmin()->unverified()->create();

    $this->actingAs($viewer)->get(route('profile.edit'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('navCounts', []));
});

test('a partial reload refreshes the counts and the permissions', function () {
    $viewer = User::factory()->staff(RoleName::Admin)->withPermissions(
        Permission::REFERENTIEL_TYPES_LIST,
        Permission::OEUVRE_LIST,
    )->create();
    $url = route('admin.referentiel.types');
    $this->actingAs($viewer);
    $headers = navPartialHeaders($url, 'admin/referentiel/Types', 'rows');

    $before = $this->get($url, $headers)->assertOk()->json('props');
    expect(array_keys($before))->toEqualCanonicalizing(['rows', 'auth', 'navCounts', 'errors'])
        ->and($before['navCounts'])->toBe(['oeuvres' => 0, 'types' => 4]);

    // Elsewhere: one total changes and one grant is revoked.
    Oeuvre::factory()->submitted()->create();
    RegisterType::factory()->create();
    $viewer->revokePermissionTo(Permission::OEUVRE_LIST->value);
    app(PermissionRegistrar::class)->forgetCachedPermissions();

    $after = $this->actingAs(User::query()->findOrFail($viewer->id))->get($url, $headers)->assertOk()->json('props');
    expect($after['navCounts'])->toBe(['types' => 5])
        ->and($after['auth']['can'])->toBe(['referentiel.types.list']);
});

test('a successful create moves its badge on the page it returns to', function () {
    $viewer = User::factory()->superAdmin()->create();
    $before = RegisterType::query()->count();

    $this->actingAs($viewer)
        ->from(route('admin.referentiel.types'))
        ->followingRedirects()
        ->post(route('admin.referentiel.types.store'), ['name' => 'Sculpteurs'])
        ->assertInertia(fn (Assert $page) => $page->where('navCounts.types', $before + 1));
});

test('all the totals cost one statement, and the dashboard does not count authors twice', function () {
    navData();
    $viewer = User::factory()->superAdmin()->create();

    $statements = [];
    DB::listen(function ($query) use (&$statements): void {
        $statements[] = strtolower($query->sql);
    });

    $this->actingAs($viewer)->get(route('admin.dashboard'))->assertOk();
    $sql = array_map(fn (string $s): string => str_replace(['"', '`'], '', $s), $statements);

    // The one aggregate names every total; the only other count over `users`
    // is the administrators widget. The authors widget adds none of its own.
    expect(array_filter($sql, fn (string $s): bool => str_contains($s, 'as authors') && str_contains($s, 'as documents')))->toHaveCount(1)
        ->and(array_filter($sql, fn (string $s): bool => str_contains($s, 'count(*)') && str_contains($s, 'users.deleted_at is null')))->toHaveCount(2);
});
