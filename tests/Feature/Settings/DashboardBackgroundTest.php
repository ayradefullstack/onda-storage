<?php

declare(strict_types=1);

use App\Enums\User\DashboardBackgroundModeEnum as Mode;
use App\Models\User;
use App\Services\Access\RoleName;
use App\Services\Appearance\DashboardBackgroundService;
use App\Services\Appearance\WallpaperImageException;
use App\Services\Appearance\WallpaperImageProcessor;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use League\Flysystem\UnableToDeleteFile;
use League\Flysystem\UnableToWriteFile;

beforeEach(function () {
    Storage::fake('wallpapers');
});

function bgPicture(int $width = 800, int $height = 600, string $name = 'photo.jpg'): UploadedFile
{
    return UploadedFile::fake()->image($name, $width, $height);
}

function bgFixture(string $name): UploadedFile
{
    return new UploadedFile(base_path("tests/fixtures/wallpapers/{$name}"), $name, null, null, true);
}

/** A PNG that is only a header: enough for every check made before decoding. */
function bgPngHeader(int $width, int $height): UploadedFile
{
    $header = 'IHDR'.pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0);

    return UploadedFile::fake()->createWithContent(
        'header.png',
        "\x89PNG\r\n\x1a\n".pack('N', 13).$header.pack('N', crc32($header)),
    );
}

/** @param  array<string, mixed>  $extra */
function bgUpload(User $user, ?UploadedFile $image = null, array $extra = []): TestResponse
{
    return test()->actingAs($user)
        ->from(route('appearance.edit'))
        ->post(route('appearance.background.store'), ['image' => $image ?? bgPicture()] + $extra);
}

/** @param  array<string, mixed>  $extra */
function bgMode(User $user, mixed $mode, array $extra = []): TestResponse
{
    return test()->actingAs($user)
        ->from(route('appearance.edit'))
        ->put(route('appearance.background.update'), ['mode' => $mode] + $extra);
}

function bgDelete(User $user): TestResponse
{
    return test()->actingAs($user)
        ->from(route('appearance.edit'))
        ->delete(route('appearance.background.destroy'));
}

/** @return list<string> every file on the wallpapers disk */
function bgFiles(): array
{
    return array_values(Storage::disk('wallpapers')->allFiles());
}

/** The whole Inertia page object of `$url`, as the browser would receive it. */
function bgPage(?User $user, string $url): array
{
    $test = $user === null ? test() : test()->actingAs($user->fresh());

    return $test->get($url)->assertOk()->viewData('page');
}

function bgShow(User $user, array $headers = []): TestResponse
{
    return test()->actingAs($user->fresh())->get(route('appearance.background.show'), $headers);
}

/** A user whose row selects a file that is really on the disk. */
function bgUserWithPicture(Mode $mode = Mode::PHOTO): User
{
    $user = User::factory()->create();
    $path = "{$user->uuid}/01EXISTING.webp";
    Storage::disk('wallpapers')->put($path, 'old-bytes');
    $user->forceFill(['dashboard_background_mode' => $mode, 'dashboard_background_path' => $path])->save();

    return $user->fresh();
}

/** The request an open appearance page sends to refresh only some of its props. */
function bgPartialReload(string $version): TestResponse
{
    return test()->get(route('appearance.edit'), [
        'Accept' => 'text/html, application/xhtml+xml',
        'X-Requested-With' => 'XMLHttpRequest',
        'X-Inertia' => 'true',
        'X-Inertia-Version' => $version,
        'X-Inertia-Partial-Component' => 'settings/Appearance',
        'X-Inertia-Partial-Data' => 'dashboardBackground,auth',
    ]);
}

$limits = [
    'maxBytes' => 8388608,
    'minWidth' => 640,
    'minHeight' => 360,
    'maxWidth' => 6000,
    'maxHeight' => 6000,
    'types' => ['image/jpeg', 'image/png', 'image/webp'],
];

// ---------------------------------------------------------------- shared prop

test('a new and an existing account start on the 3D scene without a picture', function () use ($limits) {
    $user = User::factory()->create();

    foreach ([$user, $user->fresh()] as $instance) {
        $page = test()->actingAs($instance)->get(route('appearance.edit'))->assertOk()->viewData('page');

        expect($page['props']['dashboardBackground'])->toBe(['mode' => 'onda3d', 'imageUrl' => null, 'limits' => $limits]);
    }
});

test('guests get a null prop', function () {
    $page = bgPage(null, route('login'));

    expect($page['props'])->toHaveKey('dashboardBackground')
        ->and($page['props']['dashboardBackground'])->toBeNull();
});

test('an unverified account still receives its own prop', function () {
    $user = User::factory()->unverified()->create();

    expect(bgPage($user, route('profile.edit'))['props']['dashboardBackground']['mode'])->toBe('onda3d');
});

test('the image url is relative, versioned and changes with every upload', function () {
    $user = User::factory()->create();

    bgUpload($user);
    $first = bgPage($user, route('appearance.edit'))['props']['dashboardBackground'];

    bgUpload($user);
    $second = bgPage($user, route('appearance.edit'))['props']['dashboardBackground'];

    expect($first['mode'])->toBe('photo')
        ->and($first['imageUrl'])->toMatch('#^/settings/appearance/background/image\?v=[0-9a-f]{16}$#')
        ->and($second['imageUrl'])->toMatch('#^/settings/appearance/background/image\?v=[0-9a-f]{16}$#')
        ->and($second['imageUrl'])->not->toBe($first['imageUrl']);
});

test('a partial reload returns only the asked props, including a change made in another session', function () {
    $user = bgUserWithPicture();
    $page = bgPage($user, route('appearance.edit'));

    // The same account on another device: a new picture, then another mode.
    $service = app(DashboardBackgroundService::class);
    $service->replaceImage($user->fresh(), bgPicture());
    $service->setMode($user->fresh(), Mode::PLAIN);

    $this->actingAs($user->fresh());
    $response = bgPartialReload((string) $page['version'])->assertOk()->assertHeader('X-Inertia', 'true');
    $props = $response->json('props');
    $url = route('appearance.background.show', ['v' => $service->version($user->fresh()->dashboard_background_path)], false);

    // `errors` is Inertia's own "always" prop.
    expect($response->json('component'))->toBe('settings/Appearance')
        ->and(array_keys($props))->toEqualCanonicalizing(['auth', 'dashboardBackground', 'errors'])
        ->and($props['auth']['user']['uuid'])->toBe($user->uuid)
        ->and($props['dashboardBackground']['mode'])->toBe('plain')
        ->and($props['dashboardBackground']['imageUrl'])->toBe($url)
        ->and($url)->not->toBe($page['props']['dashboardBackground']['imageUrl']);
});

test('a partial reload after switching account returns only the new account', function () {
    $alice = bgUserWithPicture();
    $bob = bgUserWithPicture(Mode::GRADIENT);
    $version = (string) bgPage($alice, route('appearance.edit'))['version'];
    $aliceBackground = bgPartialReload($version)->assertOk()->json('props.dashboardBackground');

    $this->actingAs($bob->fresh());
    $response = bgPartialReload($version)->assertOk();
    $service = app(DashboardBackgroundService::class);

    expect($response->json('props.auth.user.uuid'))->toBe($bob->uuid)
        ->and($response->json('props.dashboardBackground.mode'))->toBe('gradient')
        ->and($response->json('props.dashboardBackground.imageUrl'))
        ->toBe(route('appearance.background.show', ['v' => $service->version($bob->dashboard_background_path)], false))
        ->not->toBe($aliceBackground['imageUrl'])
        ->and($response->getContent())->not->toContain($alice->uuid)
        ->not->toContain($service->version($alice->dashboard_background_path));
});

test('a partial reload without a session is sent to the login page', function () {
    $version = (string) bgPage(null, route('login'))['version'];

    bgPartialReload($version)->assertRedirect(route('login'));
});

// ---------------------------------------------------------------------- upload

test('a jpeg, png or webp upload is stored as webp and selected', function (string $name) {
    $user = User::factory()->create();

    bgUpload($user, bgPicture(800, 600, $name))
        ->assertStatus(303)
        ->assertRedirect(route('appearance.edit'))
        ->assertSessionHasNoErrors();

    $user->refresh();

    expect($user->dashboard_background_mode)->toBe(Mode::PHOTO)
        ->and($user->dashboard_background_path)->toMatch('#^'.$user->uuid.'/[0-9A-Z]{26}\.webp$#')
        ->and(bgFiles())->toBe([$user->dashboard_background_path])
        ->and(getimagesizefromstring(Storage::disk('wallpapers')->get($user->dashboard_background_path))[2])->toBe(IMAGETYPE_WEBP);
})->with(['photo.jpg', 'photo.jpeg', 'photo.png', 'photo.webp']);

test('a large upload is downscaled and a rotated one ends upright without its EXIF data', function () {
    $user = User::factory()->create();

    bgUpload($user, bgPicture(4000, 1000))->assertSessionHasNoErrors();
    $wide = getimagesizefromstring(Storage::disk('wallpapers')->get($user->fresh()->dashboard_background_path));

    bgUpload($user, bgFixture('rotated-orientation6.jpg'))->assertSessionHasNoErrors();
    $bytes = Storage::disk('wallpapers')->get($user->fresh()->dashboard_background_path);
    $rotated = getimagesizefromstring($bytes);

    expect([$wide[0], $wide[1]])->toBe([2560, 640])
        ->and([$rotated[0], $rotated[1]])->toBe([400, 800])
        ->and($bytes)->not->toContain('Exif');
});

test('an unacceptable file is refused and nothing changes', function (Closure $file, string $key, array $replace = []) {
    $user = bgUserWithPicture(Mode::GRADIENT);
    $before = $user->dashboard_background_path;

    bgUpload($user, $file())->assertSessionHasErrors(['image' => __($key, $replace)]);

    expect($user->fresh()->dashboard_background_path)->toBe($before)
        ->and($user->fresh()->dashboard_background_mode)->toBe(Mode::GRADIENT)
        ->and(bgFiles())->toBe([$before]);
})->with(function () {
    $dimensions = ['min_width' => 640, 'min_height' => 360, 'max_width' => 6000, 'max_height' => 6000];

    return [
        'svg' => [fn () => bgFixture('vector.svg'), 'appearance.type'],
        'gif' => [fn () => bgFixture('picture.gif'), 'appearance.type'],
        'text renamed .jpg' => [fn () => bgFixture('text.jpg'), 'appearance.type'],
        'png with a forged header' => [fn () => bgFixture('forged-header.png'), 'appearance.decode'],
        'animated webp' => [fn () => bgFixture('animated.webp'), 'appearance.decode'],
        'over 8 MB' => [fn () => bgPicture()->size(8193), 'appearance.size', ['max' => 8]],
        'too narrow' => [fn () => bgPicture(639, 600), 'appearance.dimensions', $dimensions],
        'too short' => [fn () => bgPicture(800, 359), 'appearance.dimensions', $dimensions],
        'too wide' => [fn () => bgPngHeader(6001, 400), 'appearance.dimensions', $dimensions],
        'too tall' => [fn () => bgPngHeader(700, 6001), 'appearance.dimensions', $dimensions],
        'over 16 megapixels' => [fn () => bgPngHeader(5000, 4000), 'appearance.pixels'],
    ];
});

test('a missing file is refused', function (array $payload) {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->post(route('appearance.background.store'), $payload)
        ->assertSessionHasErrors(['image' => __('appearance.required')]);

    expect(bgFiles())->toBe([]);
})->with([
    'nothing' => [[]],
    'a string' => [['image' => '/etc/passwd']],
]);

test('refusals are written in the language of the user', function (string $locale) {
    $user = User::factory()->create();

    $this->withUnencryptedCookie('locale', $locale);

    bgUpload($user, bgFixture('picture.gif'))
        ->assertSessionHasErrors(['image' => trans('appearance.type', [], $locale)]);
    bgMode($user, 'photo')
        ->assertSessionHasErrors(['mode' => trans('appearance.photo_missing', [], $locale)]);
    bgMode($user, 'hologram')
        ->assertSessionHasErrors(['mode' => trans('appearance.mode', [], $locale)]);

    expect(trans('appearance.type', [], $locale))->not->toBe('appearance.type');
})->with(['ar', 'fr', 'en']);

test('the three languages define the same messages', function () {
    $keys = fn (string $locale): array => array_keys(require lang_path("{$locale}/appearance.php"));

    expect($keys('ar'))->toBe($keys('en'))
        ->and($keys('fr'))->toBe($keys('en'));
});

test('a path sent by the client is ignored everywhere', function () {
    $victim = bgUserWithPicture();
    $user = User::factory()->create();
    $forged = [
        'path' => $victim->dashboard_background_path,
        'dashboard_background_path' => $victim->dashboard_background_path,
        'dashboard_background_mode' => Mode::PHOTO->value,
    ];

    bgMode($user, 'plain', $forged)->assertSessionHasNoErrors();
    expect($user->fresh()->dashboard_background_path)->toBeNull();

    bgUpload($user, null, $forged)->assertSessionHasNoErrors();
    expect($user->fresh()->dashboard_background_path)->toStartWith($user->uuid.'/');

    $this->actingAs($user->fresh())->delete(route('appearance.background.destroy'), $forged);

    expect(bgFiles())->toBe([$victim->dashboard_background_path])
        ->and($victim->fresh()->dashboard_background_path)->toBe($victim->dashboard_background_path);
});

test('the columns cannot be mass assigned', function () {
    $user = User::factory()->create();

    expect($user->isFillable('dashboard_background_path'))->toBeFalse()
        ->and($user->isFillable('dashboard_background_mode'))->toBeFalse();
});

// ------------------------------------------------------------------------ mode

test('every non-photo mode can be chosen and the picture is kept', function (string $key) {
    $user = bgUserWithPicture();
    $path = $user->dashboard_background_path;

    bgMode($user, $key)->assertStatus(303)->assertRedirect(route('appearance.edit'))->assertSessionHasNoErrors();

    expect($user->fresh()->dashboard_background_mode->key())->toBe($key)
        ->and($user->fresh()->dashboard_background_path)->toBe($path)
        ->and(bgFiles())->toBe([$path]);

    bgMode($user, 'photo')->assertSessionHasNoErrors();

    expect($user->fresh()->dashboard_background_mode)->toBe(Mode::PHOTO);
})->with(['onda3d', 'gradient', 'plain']);

test('the photo mode needs a picture', function () {
    $user = User::factory()->create();

    bgMode($user, 'photo')->assertSessionHasErrors(['mode' => __('appearance.photo_missing')]);

    expect($user->fresh()->dashboard_background_mode)->toBe(Mode::ONDA3D);
});

test('an unknown mode is a 422', function (mixed $mode) {
    $user = User::factory()->create();

    $this->actingAs($user)
        ->putJson(route('appearance.background.update'), ['mode' => $mode])
        ->assertStatus(422)
        ->assertJsonValidationErrors('mode');

    expect($user->fresh()->dashboard_background_mode)->toBe(Mode::ONDA3D);
})->with([
    'unknown key' => 'hologram',
    'upper case' => 'PLAIN',
    'unknown value' => 99,
    'empty' => '',
    'array' => [['plain']],
]);

// ---------------------------------------------------------------------- delete

test('deleting the active picture falls back to the 3D scene', function () {
    $user = bgUserWithPicture();

    bgDelete($user)->assertStatus(303)->assertRedirect(route('appearance.edit'));

    expect($user->fresh()->dashboard_background_mode)->toBe(Mode::ONDA3D)
        ->and($user->fresh()->dashboard_background_path)->toBeNull()
        ->and(bgFiles())->toBe([]);
});

test('deleting an inactive picture keeps the chosen mode', function () {
    $user = bgUserWithPicture(Mode::GRADIENT);

    bgDelete($user);

    expect($user->fresh()->dashboard_background_mode)->toBe(Mode::GRADIENT)
        ->and(bgFiles())->toBe([]);
});

test('deleting without a picture, or twice, is a harmless no-op', function () {
    $user = User::factory()->create();

    bgDelete($user)->assertStatus(303)->assertSessionHasNoErrors();

    bgUpload($user);
    bgDelete($user)->assertStatus(303);
    bgDelete($user)->assertStatus(303)->assertSessionHasNoErrors();

    expect($user->fresh()->dashboard_background_path)->toBeNull()
        ->and(bgFiles())->toBe([]);
});

// ------------------------------------------------- replacement and concurrency

test('a replacement leaves only the new picture', function () {
    $user = User::factory()->create();

    bgUpload($user);
    $first = $user->fresh()->dashboard_background_path;

    bgUpload($user);
    $second = $user->fresh()->dashboard_background_path;

    expect($second)->not->toBe($first)
        ->and(bgFiles())->toBe([$second]);
});

test('a request holding an outdated user instance still removes what the row really selected', function () {
    $user = User::factory()->create();
    $stale = $user->fresh();
    $service = app(DashboardBackgroundService::class);

    $service->replaceImage($user, bgPicture());
    $service->replaceImage($stale, bgPicture());

    expect(bgFiles())->toBe([$user->fresh()->dashboard_background_path]);
});

test('replace after delete and delete after replace stay consistent', function () {
    $user = User::factory()->create();

    bgUpload($user);
    bgDelete($user);
    bgUpload($user);

    expect(bgFiles())->toBe([$user->fresh()->dashboard_background_path])
        ->and($user->fresh()->dashboard_background_mode)->toBe(Mode::PHOTO);

    bgDelete($user);

    expect(bgFiles())->toBe([])
        ->and($user->fresh()->dashboard_background_path)->toBeNull();

    bgMode($user, 'photo')->assertSessionHasErrors(['mode' => __('appearance.photo_missing')]);
});

test('an upload prunes stale orphans of this user only', function () {
    $user = User::factory()->create();
    $disk = Storage::disk('wallpapers');

    foreach (["{$user->uuid}/stale.webp", "{$user->uuid}/fresh.webp", 'someone-else/stale.webp'] as $path) {
        $disk->put($path, 'orphan');
    }

    touch($disk->path("{$user->uuid}/stale.webp"), now()->subMinutes(20)->getTimestamp());
    touch($disk->path("{$user->uuid}/fresh.webp"), now()->subMinute()->getTimestamp());
    touch($disk->path('someone-else/stale.webp'), now()->subMinutes(20)->getTimestamp());

    bgUpload($user);

    $disk->assertMissing("{$user->uuid}/stale.webp");
    $disk->assertExists(["{$user->uuid}/fresh.webp", 'someone-else/stale.webp', $user->fresh()->dashboard_background_path]);
});

// -------------------------------------------------------------------- failures

test('a failure inside the transaction keeps the old picture and mode', function (string $event) {
    $user = bgUserWithPicture(Mode::GRADIENT);
    $old = $user->dashboard_background_path;
    $thrown = false;

    User::{$event}(function () use (&$thrown): void {
        if (! $thrown) {
            $thrown = true;

            throw new RuntimeException('forced failure');
        }
    });

    bgUpload($user)->assertStatus(500);

    expect($thrown)->toBeTrue()
        ->and($user->fresh()->dashboard_background_path)->toBe($old)
        ->and($user->fresh()->dashboard_background_mode)->toBe(Mode::GRADIENT)
        ->and(bgFiles())->toBe([$old]);
})->with(['before the write' => 'saving', 'after the write' => 'saved']);

test('a processing failure writes nothing and reports it on the image field', function () {
    $user = bgUserWithPicture();
    $old = $user->dashboard_background_path;

    $this->partialMock(WallpaperImageProcessor::class)
        ->shouldReceive('normalize')
        ->once()
        ->andThrow(new WallpaperImageException(WallpaperImageException::DECODE));

    bgUpload($user)->assertSessionHasErrors(['image' => __('appearance.decode')]);

    expect($user->fresh()->dashboard_background_path)->toBe($old)
        ->and(bgFiles())->toBe([$old]);
});

test('a server that cannot encode WebP answers with a message on the image field', function () {
    $user = bgUserWithPicture();
    $old = $user->dashboard_background_path;

    $this->app->instance(WallpaperImageProcessor::class, new class extends WallpaperImageProcessor
    {
        protected function hasFunction(string $name): bool
        {
            return $name !== 'imagewebp' && parent::hasFunction($name);
        }
    });

    bgUpload($user)->assertStatus(302)->assertSessionHasErrors(['image' => __('appearance.storage')]);

    expect($user->fresh()->dashboard_background_path)->toBe($old)
        ->and(bgFiles())->toBe([$old]);
});

test('a failed disk write leaves the row alone', function () {
    $user = bgUserWithPicture(Mode::PLAIN);
    $old = $user->dashboard_background_path;

    $disk = Mockery::mock(Filesystem::class);
    $disk->shouldReceive('put')->once()->andThrow(UnableToWriteFile::atLocation('x'));
    $disk->shouldReceive('delete')->once()->withArgs(fn (string $path): bool => $path !== $old)->andReturnTrue();
    Storage::set('wallpapers', $disk);

    bgUpload($user)->assertSessionHasErrors(['image' => __('appearance.storage')]);

    expect($user->fresh()->dashboard_background_path)->toBe($old)
        ->and($user->fresh()->dashboard_background_mode)->toBe(Mode::PLAIN);
});

test('a failed removal of the old picture is logged and the request still succeeds', function (string $action) {
    $user = bgUserWithPicture();
    $old = $user->dashboard_background_path;

    $disk = Mockery::mock(Filesystem::class);
    $disk->shouldReceive('put')->andReturnTrue();
    $disk->shouldReceive('files')->andReturn([]);
    $disk->shouldReceive('delete')->with($old)->once()->andThrow(UnableToDeleteFile::atLocation($old));
    Storage::set('wallpapers', $disk);
    Log::spy();

    ($action === 'replace' ? bgUpload($user) : bgDelete($user))
        ->assertStatus(303)
        ->assertSessionHasNoErrors();

    expect($user->fresh()->dashboard_background_path)->not->toBe($old);
    Log::shouldHaveReceived('warning')->with('wallpaper.delete_failed', Mockery::any())->once();
})->with(['replace', 'delete']);

// -------------------------------------------------------------------- delivery

test('the owner receives the picture with the exact headers', function () {
    $user = User::factory()->create();
    bgUpload($user);
    $path = $user->fresh()->dashboard_background_path;
    $etag = '"'.app(DashboardBackgroundService::class)->version($path).'"';

    $response = bgShow($user)->assertOk();

    $response->assertHeader('Content-Type', 'image/webp')
        ->assertHeader('X-Content-Type-Options', 'nosniff')
        ->assertHeader('Cache-Control', 'no-cache, private')
        ->assertHeader('ETag', $etag)
        ->assertHeader('Vary', 'Cookie')
        ->assertHeader('Content-Security-Policy', "default-src 'none'; sandbox");

    expect($response->headers->get('Content-Disposition'))->toStartWith('inline;')->toContain('background.webp')
        ->and($response->streamedContent())->toBe(Storage::disk('wallpapers')->get($path));
});

test('a matching tag is answered with an empty 304', function (string $prefix) {
    $user = bgUserWithPicture();
    $etag = '"'.app(DashboardBackgroundService::class)->version($user->dashboard_background_path).'"';

    $response = bgShow($user, ['If-None-Match' => $prefix.$etag]);

    $response->assertStatus(304)
        ->assertHeader('ETag', $etag)
        ->assertHeader('Cache-Control', 'no-cache, private')
        ->assertHeader('Vary', 'Cookie');
    expect($response->getContent())->toBe('');
})->with(['strong' => '', 'weak' => 'W/']);

test('an outdated tag gets the picture again', function () {
    bgShow(bgUserWithPicture(), ['If-None-Match' => '"0000000000000000"'])->assertOk();
});

test('the picture keeps its revision across page loads and mode changes', function () {
    $user = User::factory()->create();
    bgUpload($user)->assertSessionHasNoErrors();

    $url = bgPage($user, route('appearance.edit'))['props']['dashboardBackground']['imageUrl'];
    $etag = (string) bgShow($user)->assertOk()->headers->get('ETag');

    expect($url)->toEndWith('?v='.trim($etag, '"'))
        ->and(bgPage($user, route('appearance.edit'))['props']['dashboardBackground']['imageUrl'])->toBe($url)
        ->and(bgPage($user, route('profile.edit'))['props']['dashboardBackground']['imageUrl'])->toBe($url);

    foreach (['gradient', 'plain', 'onda3d', 'photo'] as $mode) {
        bgMode($user->fresh(), $mode)->assertSessionHasNoErrors();
        $background = bgPage($user, route('appearance.edit'))['props']['dashboardBackground'];

        expect($background['mode'])->toBe($mode)
            ->and($background['imageUrl'])->toBe($url);
        bgShow($user)->assertOk()->assertHeader('ETag', $etag);
    }

    bgShow($user, ['If-None-Match' => $etag])->assertStatus(304)->assertHeader('ETag', $etag);
});

test('an old picture address gives nothing after a delete and only the new picture after another upload', function () {
    $user = User::factory()->create();
    $disk = Storage::disk('wallpapers');

    bgUpload($user, bgPicture(800, 600))->assertSessionHasNoErrors();
    $oldUrl = bgPage($user, route('appearance.edit'))['props']['dashboardBackground']['imageUrl'];
    $oldTag = (string) bgShow($user)->assertOk()->headers->get('ETag');
    $oldBytes = (string) $disk->get($user->fresh()->dashboard_background_path);

    bgDelete($user->fresh())->assertStatus(303);

    foreach ([[], ['If-None-Match' => $oldTag]] as $headers) {
        $response = $this->actingAs($user->fresh())->get($oldUrl, $headers)
            ->assertNotFound()
            ->assertHeaderMissing('ETag');

        expect($response->getContent())->not->toContain($oldBytes);
    }

    bgUpload($user->fresh(), bgPicture(700, 500))->assertSessionHasNoErrors();
    $newBytes = (string) $disk->get($user->fresh()->dashboard_background_path);
    $response = $this->actingAs($user->fresh())->get($oldUrl, ['If-None-Match' => $oldTag])->assertOk();

    expect($response->headers->get('ETag'))->not->toBe($oldTag)
        ->and($response->streamedContent())->toBe($newBytes)->not->toBe($oldBytes);
});

test('there is a 404 without a picture or when its file is gone', function () {
    bgShow(User::factory()->create())->assertNotFound();

    $user = bgUserWithPicture();
    Storage::disk('wallpapers')->delete($user->dashboard_background_path);

    bgShow($user)->assertNotFound();
});

test('nobody can read another account\'s picture', function () {
    $alice = User::factory()->create();
    $bob = User::factory()->create();
    bgUpload($alice, bgFixture('rotated-orientation6.jpg'));
    $aliceUrl = bgPage($alice, route('appearance.edit'))['props']['dashboardBackground']['imageUrl'];
    $aliceTag = bgShow($alice)->headers->get('ETag');

    $this->actingAs($bob)->get($aliceUrl)->assertNotFound();
    $this->actingAs($bob)->get($aliceUrl, ['If-None-Match' => $aliceTag])->assertNotFound();

    bgUpload($bob, bgPicture(700, 500));

    $response = $this->actingAs($bob->fresh())->get($aliceUrl, ['If-None-Match' => $aliceTag])->assertOk();
    $bytes = $response->streamedContent();

    expect($bytes)->toBe(Storage::disk('wallpapers')->get($bob->fresh()->dashboard_background_path))
        ->not->toBe(Storage::disk('wallpapers')->get($alice->fresh()->dashboard_background_path));
});

test('loading the picture is never remembered as the previous page', function () {
    $user = bgUserWithPicture();

    $this->actingAs($user)->get(route('appearance.edit'))->assertOk();
    bgShow($user)->assertOk();

    expect(session()->previousUrl())->toBe(route('appearance.edit'));
});

// ------------------------------------------------------------------- state read

/** The request a tab makes to learn what another one changed. */
function bgState(): TestResponse
{
    return test()->get(route('appearance.background.state'), [
        'Accept' => 'application/json',
        'X-Requested-With' => 'XMLHttpRequest',
    ]);
}

test('the owner reads their own background state, never stored by the browser', function () {
    $user = bgUserWithPicture();
    $this->actingAs($user);

    $response = bgState()->assertOk();

    expect($response->json())->toBe([
        'owner' => $user->uuid,
        'dashboardBackground' => app(DashboardBackgroundService::class)->shared($user),
    ])->and((string) $response->headers->get('Cache-Control'))->toContain('no-store')->toContain('private');
});

test('the state read answers a guest with 401, not a redirect', function () {
    bgState()->assertUnauthorized();
});

test('an unverified account reads its own state', function () {
    $user = User::factory()->unverified()->create();
    $this->actingAs($user);

    bgState()->assertOk()->assertJsonPath('owner', $user->uuid);
});

test('the state read reflects a change made in another session', function () {
    $user = bgUserWithPicture();
    $this->actingAs($user->fresh());
    $before = bgState()->assertOk()->json('dashboardBackground.imageUrl');

    $service = app(DashboardBackgroundService::class);
    $service->replaceImage($user->fresh(), bgPicture());
    $service->setMode($user->fresh(), Mode::PLAIN);
    $this->actingAs($user->fresh());

    $response = bgState()->assertOk()->assertJsonPath('dashboardBackground.mode', 'plain');

    expect($response->json('dashboardBackground.imageUrl'))->not->toBe($before);
});

test('the state read has no side effect and runs no page', function () {
    $user = bgUserWithPicture();
    $this->actingAs($user)->get(route('appearance.edit'))->assertOk();
    $ledgers = fn (): array => array_map(
        fn (string $table): int => DB::table($table)->count(),
        ['file_access_logs', 'account_audit_logs', 'oeuvre_reviews'],
    );
    $before = $ledgers();

    DB::enableQueryLog();
    $response = bgState()->assertOk();
    $writes = array_filter(
        array_column(DB::getQueryLog(), 'query'),
        fn (string $sql): bool => preg_match('/^\s*(insert|update|delete)\b/i', $sql) === 1,
    );
    DB::disableQueryLog();

    expect($writes)->toBe([])
        ->and($ledgers())->toBe($before)
        ->and(session()->previousUrl())->toBe(route('appearance.edit'))
        ->and($response->headers->has('X-Inertia'))->toBeFalse()
        ->and((string) $response->headers->get('Vary'))->not->toContain('X-Inertia')
        ->and(array_keys($response->json()))->toBe(['owner', 'dashboardBackground']);
});

test('the state read never returns another account\'s background', function () {
    $alice = bgUserWithPicture();
    $bob = bgUserWithPicture(Mode::GRADIENT);
    $this->actingAs($bob);

    $response = bgState()->assertOk()
        ->assertJsonPath('owner', $bob->uuid)
        ->assertJsonPath('dashboardBackground.mode', 'gradient');

    expect($response->getContent())->not->toContain($alice->uuid)
        ->not->toContain(app(DashboardBackgroundService::class)->version($alice->dashboard_background_path));
});

test('the state read has its own limit and leaves the others alone', function () {
    $user = bgUserWithPicture();
    $this->actingAs($user);

    foreach (range(1, 60) as $attempt) {
        bgState()->assertOk();
    }

    bgState()->assertStatus(429);
    bgShow($user)->assertOk();
    bgUpload($user)->assertStatus(303)->assertSessionHasNoErrors();
});

// --------------------------------------------------------------------- privacy

test('the path and the storage root never reach the client', function () {
    $author = User::factory()->withRole('author')->create();
    $staffMember = User::factory()->businessAdmin()->create();
    $superAdmin = User::factory()->superAdmin()->create();

    foreach ([$author, $staffMember, $superAdmin] as $user) {
        bgUpload($user)->assertSessionHasNoErrors();
    }

    $this->withSession(['auth.password_confirmed_at' => time()]);

    $pages = [
        [$author, route('appearance.edit')],
        [$author, route('profile.edit')],
        [$superAdmin, route('admin.authors.show', $author)],
        [$superAdmin, route('admin.authors.index')],
        [$superAdmin, route('admin.accounts.index')],
        [$superAdmin, route('admin.accounts.edit', $staffMember)],
    ];

    $secrets = ['dashboard_background', 'app/wallpapers', str_replace('\\', '/', Storage::disk('wallpapers')->path(''))];

    foreach ([$author, $staffMember, $superAdmin] as $user) {
        $secrets[] = basename((string) $user->fresh()->dashboard_background_path, '.webp');
    }

    $payloads = array_map(
        fn (array $page): string => (string) json_encode(bgPage($page[0], $page[1]), JSON_UNESCAPED_SLASHES),
        $pages,
    );
    $payloads[] = (string) json_encode($author->fresh()->toArray(), JSON_UNESCAPED_SLASHES);
    $payloads[] = $author->fresh()->toJson(JSON_UNESCAPED_SLASHES);

    foreach ($payloads as $payload) {
        foreach ($secrets as $secret) {
            expect($payload)->not->toContain($secret);
        }
    }
});

// ---------------------------------------------------------------------- access

test('guests are sent to the login page', function (string $method, string $route) {
    $this->{$method}(route($route))->assertRedirect(route('login'));
})->with([
    ['put', 'appearance.background.update'],
    ['post', 'appearance.background.store'],
    ['delete', 'appearance.background.destroy'],
    ['get', 'appearance.background.show'],
]);

test('unverified accounts are sent to the verification notice', function (string $method, string $route) {
    $this->actingAs(User::factory()->unverified()->create())
        ->{$method}(route($route))
        ->assertRedirect(route('verification.notice'));

    expect(bgFiles())->toBe([]);
})->with([
    ['put', 'appearance.background.update'],
    ['post', 'appearance.background.store'],
    ['delete', 'appearance.background.destroy'],
    ['get', 'appearance.background.show'],
]);

test('every kind of account manages its own background', function (Closure $factory) {
    $user = $factory()->create();

    bgUpload($user)->assertStatus(303)->assertSessionHasNoErrors();
    bgShow($user)->assertOk();
    bgMode($user, 'gradient')->assertStatus(303)->assertSessionHasNoErrors();
    bgDelete($user)->assertStatus(303);

    expect($user->fresh()->dashboard_background_mode)->toBe(Mode::GRADIENT)
        ->and(bgFiles())->toBe([]);
})->with([
    'author' => [fn () => User::factory()->withRole('author')],
    'admin without any grant' => [fn () => User::factory()->staff(RoleName::Admin)],
    'super admin' => [fn () => User::factory()->superAdmin()],
    'developer' => [fn () => User::factory()->developer()],
]);

test('the eleventh upload within a minute is throttled', function () {
    $user = User::factory()->create();

    foreach (range(1, 10) as $attempt) {
        $this->actingAs($user)->post(route('appearance.background.store'))->assertSessionHasErrors('image');
    }

    $this->actingAs($user)->post(route('appearance.background.store'), ['image' => bgPicture()])->assertStatus(429);

    expect(bgFiles())->toBe([]);
});

test('loading the picture does not use up the upload allowance', function () {
    $user = bgUserWithPicture();

    foreach (range(1, 15) as $attempt) {
        bgShow($user)->assertOk();
    }

    bgUpload($user)->assertStatus(303)->assertSessionHasNoErrors();
});

test('a soft-deleted account keeps its picture and choice', function () {
    $user = bgUserWithPicture();
    $path = $user->dashboard_background_path;

    $this->actingAs($user)->delete(route('profile.destroy'), ['password' => 'password']);

    $trashed = User::withTrashed()->findOrFail($user->id);

    expect($trashed->trashed())->toBeTrue()
        ->and($trashed->dashboard_background_path)->toBe($path)
        ->and($trashed->dashboard_background_mode)->toBe(Mode::PHOTO);
    Storage::disk('wallpapers')->assertExists($path);
});
