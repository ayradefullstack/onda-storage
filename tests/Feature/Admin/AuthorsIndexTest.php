<?php

declare(strict_types=1);

use App\Enums\Oeuvre\StatusEnum as OeuvreStatus;
use App\Models\MediaFile;
use App\Models\Oeuvre;
use App\Models\StorageQuota;
use App\Models\User;
use App\Models\Wilaya;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

test('the authors index lists every author and excludes admins', function () {
    $admin = User::factory()->businessAdmin()->create();
    $author1 = User::factory()->withRole('author')->create();
    $author2 = User::factory()->withRole('author')->create();

    $response = $this->actingAs($admin)->get(route('admin.authors.index'));

    $response->assertInertia(fn (Assert $page) => $page
        ->component('admin/authors/Index')
        ->has('authors.data', 2)
    );

    $emails = collect($response->viewData('page')['props']['authors']['data'])->pluck('email');

    expect($emails)->toContain($author1->email, $author2->email)
        ->not->toContain($admin->email);
});

test('works count, files count and storage used are correct against seeded data', function () {
    $admin = User::factory()->businessAdmin()->create();
    $author = User::factory()->withRole('author')->create();

    $oeuvreOne = Oeuvre::factory()->create(['author_id' => $author->id, 'status' => OeuvreStatus::SUBMITTED]);
    $oeuvreTwo = Oeuvre::factory()->create(['author_id' => $author->id, 'status' => OeuvreStatus::DRAFT]);
    MediaFile::factory()->count(2)->create(['oeuvre_id' => $oeuvreOne->id, 'size_bytes' => 1000]);
    MediaFile::factory()->count(1)->create(['oeuvre_id' => $oeuvreTwo->id, 'size_bytes' => 500]);

    StorageQuota::factory()->create([
        'user_id' => $author->id,
        'used_bytes' => 2500,
        'limit_bytes' => 10_000,
    ]);

    $response = $this->actingAs($admin)->get(route('admin.authors.index'));

    $row = collect($response->viewData('page')['props']['authors']['data'])
        ->firstWhere('email', $author->email);

    expect($row)
        ->oeuvres_count->toBe(2)
        ->files_count->toBe(3)
        ->quota_used_bytes->toBe(2500)
        ->quota_limit_bytes->toBe(10_000);
});

test('the index issues a small, fixed number of queries regardless of author count', function () {
    $admin = User::factory()->businessAdmin()->create();

    foreach (range(1, 5) as $i) {
        $author = User::factory()->withRole('author')->create();
        $oeuvre = Oeuvre::factory()->create(['author_id' => $author->id]);
        MediaFile::factory()->create(['oeuvre_id' => $oeuvre->id]);
    }

    DB::enableQueryLog();
    $this->actingAs($admin)->get(route('admin.authors.index'))->assertOk();
    $queryCount = count(DB::getQueryLog());
    DB::disableQueryLog();

    // One count query for pagination, one page-data query, plus a fixed
    // handful for auth/session/role resolution and the wilaya filter list
    // — never one that grows with the number of authors.
    expect($queryCount)->toBeLessThan(15);
});

test('search matches by name or email', function () {
    $admin = User::factory()->businessAdmin()->create();
    $match = User::factory()->withRole('author')->create(['name' => 'Karim Benali', 'email' => 'karim@example.test']);
    User::factory()->withRole('author')->create(['name' => 'Someone Else', 'email' => 'else@example.test']);

    $response = $this->actingAs($admin)->get(route('admin.authors.index', ['search' => 'karim']));

    $response->assertInertia(fn (Assert $page) => $page->has('authors.data', 1));
    expect($response->viewData('page')['props']['authors']['data'][0]['email'])->toBe($match->email);
});

test('filtering by wilaya only returns authors in that wilaya', function () {
    $admin = User::factory()->businessAdmin()->create();
    $alger = Wilaya::create(['code' => '16', 'name_ar' => 'الجزائر', 'name_fr' => 'Alger']);
    $oran = Wilaya::create(['code' => '31', 'name_ar' => 'وهران', 'name_fr' => 'Oran']);

    $inAlger = User::factory()->withRole('author')->create(['wilaya_id' => $alger->id]);
    User::factory()->withRole('author')->create(['wilaya_id' => $oran->id]);

    $response = $this->actingAs($admin)->get(route('admin.authors.index', ['wilaya' => $alger->uuid]));

    $response->assertInertia(fn (Assert $page) => $page->has('authors.data', 1));
    expect($response->viewData('page')['props']['authors']['data'][0]['email'])->toBe($inAlger->email);
});

test('last activity is the later of the newest oeuvre and the newest file, ignoring deleted rows', function () {
    $admin = User::factory()->businessAdmin()->create();
    [$byFile, $byOeuvre, $inactive] = User::factory()->count(3)->withRole('author')->create()->all();

    $old = Oeuvre::factory()->create(['author_id' => $byFile->id, 'created_at' => '2026-01-01 10:00:00']);
    MediaFile::factory()->create(['oeuvre_id' => $old->id, 'created_at' => '2026-03-01 10:00:00']);
    MediaFile::factory()->create(['oeuvre_id' => $old->id, 'created_at' => '2026-09-01 10:00:00'])->delete();

    $first = Oeuvre::factory()->create(['author_id' => $byOeuvre->id, 'created_at' => '2026-01-01 10:00:00']);
    MediaFile::factory()->create(['oeuvre_id' => $first->id, 'created_at' => '2026-02-01 10:00:00']);
    Oeuvre::factory()->create(['author_id' => $byOeuvre->id, 'created_at' => '2026-04-01 10:00:00']);
    Oeuvre::factory()->create(['author_id' => $byOeuvre->id, 'created_at' => '2026-09-01 10:00:00'])->delete();

    $rows = collect($this->actingAs($admin)->get(route('admin.authors.index'))
        ->viewData('page')['props']['authors']['data']);

    expect($rows->pluck('last_activity_at', 'uuid')->all())->toBe([
        $byOeuvre->uuid => '2026-04-01 10:00:00',
        $byFile->uuid => '2026-03-01 10:00:00',
        $inactive->uuid => null,
    ]);
});

test('the index never reads the outer author from inside a derived table', function () {
    // sqlite and MySQL 8.0.14+ accept it; MariaDB (cPanel) fails with 1054.
    $admin = User::factory()->businessAdmin()->create();
    User::factory()->withRole('author')->create();

    DB::enableQueryLog();
    $this->actingAs($admin)->get(route('admin.authors.index'))->assertOk();
    $sql = collect(DB::getQueryLog())->pluck('query')->filter(fn (string $query) => str_contains($query, 'last_activity_at'));
    DB::disableQueryLog();

    expect($sql)->not->toBeEmpty()
        ->and($sql->first())->not->toMatch('/\bfrom\s*\(/i');
});
