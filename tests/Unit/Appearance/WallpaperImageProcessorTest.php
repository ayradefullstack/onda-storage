<?php

declare(strict_types=1);

use App\Services\Appearance\WallpaperImageException;
use App\Services\Appearance\WallpaperImageProcessor;
use Tests\TestCase;

// The app is booted for its error handler: GD / EXIF warnings become
// exceptions exactly as they do in a request.
uses(TestCase::class);

/** A temporary file holding `$bytes`. */
function wallpaperTempFile(string $bytes): string
{
    $path = (string) tempnam(sys_get_temp_dir(), 'wp-');
    file_put_contents($path, $bytes);

    return $path;
}

/** 800x400 split in four: red | green over blue | white. */
function wallpaperQuadrants(): GdImage
{
    $image = imagecreatetruecolor(800, 400);

    foreach ([[0, 0, [230, 20, 20]], [400, 0, [20, 200, 20]], [0, 200, [20, 20, 230]], [400, 200, [240, 240, 240]]] as [$x, $y, $rgb]) {
        imagefilledrectangle($image, $x, $y, $x + 399, $y + 199, (int) imagecolorallocate($image, ...$rgb));
    }

    return $image;
}

/** Black, with a mark a tenth wide and high in each corner: red | green over blue | white. */
function wallpaperCornerMarks(int $width, int $height): GdImage
{
    $image = imagecreatetruecolor($width, $height);
    [$markWidth, $markHeight] = [intdiv($width, 10), intdiv($height, 10)];
    [$right, $bottom] = [$width - $markWidth, $height - $markHeight];

    foreach ([[0, 0, [230, 20, 20]], [$right, 0, [20, 200, 20]], [0, $bottom, [20, 20, 230]], [$right, $bottom, [240, 240, 240]]] as [$x, $y, $rgb]) {
        imagefilledrectangle($image, $x, $y, $x + $markWidth - 1, $y + $markHeight - 1, (int) imagecolorallocate($image, ...$rgb));
    }

    return $image;
}

function wallpaperEncode(GdImage $image, string $function): string
{
    ob_start();
    $function($image);

    return (string) ob_get_clean();
}

/** Inserts an EXIF APP1 segment carrying only the Orientation tag. */
function wallpaperWithOrientation(string $jpeg, int $orientation): string
{
    $tiff = "II*\x00".pack('V', 8).pack('v', 1).pack('vvVvv', 0x0112, 3, 1, $orientation, 0).pack('V', 0);
    $segment = "Exif\x00\x00".$tiff;

    return substr($jpeg, 0, 2)."\xFF\xE1".pack('n', strlen($segment) + 2).$segment.substr($jpeg, 2);
}

/** The name of the quadrant colour found at ($x, $y). */
function wallpaperColourAt(GdImage $image, int $x, int $y): string
{
    $rgb = imagecolorsforindex($image, (int) imagecolorat($image, $x, $y));

    return match (true) {
        $rgb['red'] > 150 && $rgb['green'] > 150 && $rgb['blue'] > 150 => 'W',
        $rgb['red'] > 150 => 'R',
        $rgb['green'] > 120 => 'G',
        default => 'B',
    };
}

function wallpaperFailure(string $path, ?WallpaperImageProcessor $processor = null): ?string
{
    try {
        ($processor ?? new WallpaperImageProcessor)->normalize($path);
    } catch (WallpaperImageException $e) {
        return $e->reason;
    }

    return null;
}

/** A processor on a pretend server: memory limit, memory in use, missing functions. */
function wallpaperProcessorOn(int $limit = -1, int $usage = 0, array $missing = []): WallpaperImageProcessor
{
    return new class($limit, $usage, $missing) extends WallpaperImageProcessor
    {
        /** @param  list<string>  $missing */
        public function __construct(private readonly int $limit, private readonly int $usage, private readonly array $missing) {}

        protected function memoryLimit(): int
        {
            return $this->limit;
        }

        protected function memoryUsage(): int
        {
            return $this->usage;
        }

        protected function hasFunction(string $name): bool
        {
            return ! in_array($name, $this->missing, true) && parent::hasFunction($name);
        }
    };
}

/** A PNG that is only a header: all that the checks before decoding read. */
function wallpaperHeader(int $width, int $height): string
{
    $header = 'IHDR'.pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0);

    return wallpaperTempFile("\x89PNG\r\n\x1a\n".pack('N', 13).$header.pack('N', crc32($header)));
}

/** The same for a JPEG: start of image and a three-component frame header. */
function wallpaperJpegHeader(int $width, int $height): string
{
    return wallpaperTempFile("\xFF\xD8\xFF\xC0".pack('n', 17)."\x08".pack('nn', $height, $width)
        ."\x03\x01\x22\x00\x02\x11\x01\x03\x11\x01\xFF\xD9");
}

/** Puts a raw EXIF (TIFF) block in front of a JPEG's image data. */
function wallpaperWithExif(string $jpeg, string $tiff): string
{
    $segment = "Exif\x00\x00".$tiff;

    return substr($jpeg, 0, 2)."\xFF\xE1".pack('n', strlen($segment) + 2).$segment.substr($jpeg, 2);
}

test('jpeg, png and webp all become webp of the same size', function (string $function) {
    $path = wallpaperTempFile(wallpaperEncode(wallpaperQuadrants(), $function));

    $bytes = (new WallpaperImageProcessor)->normalize($path);
    $info = getimagesizefromstring($bytes);

    expect($info[2])->toBe(IMAGETYPE_WEBP)
        ->and([$info[0], $info[1]])->toBe([800, 400]);

    unlink($path);
})->with(['imagejpeg', 'imagepng', 'imagewebp']);

test('the long edge is brought down to 2560 and smaller pictures are not enlarged', function (int $width, int $height, array $expected) {
    $path = wallpaperTempFile(wallpaperEncode(imagecreatetruecolor($width, $height), 'imagejpeg'));

    $info = getimagesizefromstring((new WallpaperImageProcessor)->normalize($path));

    expect([$info[0], $info[1]])->toBe($expected);

    unlink($path);
})->with([
    'landscape' => [4000, 1000, [2560, 640]],
    'portrait' => [1000, 4000, [640, 2560]],
    'already small' => [700, 500, [700, 500]],
    'exactly the limit' => [2560, 400, [2560, 400]],
]);

// The marks sit in the corners, so cropping any side, even evenly around the
// centre, would lose some of them.
test('downscaling keeps the shape and every corner of the picture', function (int $width, int $height, int $orientation, array $size, string $corners) {
    $jpeg = wallpaperEncode(wallpaperCornerMarks($width, $height), 'imagejpeg');
    $path = wallpaperTempFile($orientation === 1 ? $jpeg : wallpaperWithOrientation($jpeg, $orientation));

    $image = imagecreatefromstring((new WallpaperImageProcessor)->normalize($path));
    [$resultWidth, $resultHeight] = [imagesx($image), imagesy($image)];
    // The middle of each mark: 5% in from the two edges.
    [$x, $y] = [intdiv($resultWidth, 20), intdiv($resultHeight, 20)];

    expect([$resultWidth, $resultHeight])->toBe($size)
        ->and(
            wallpaperColourAt($image, $x, $y)
            .wallpaperColourAt($image, $resultWidth - 1 - $x, $y)
            .wallpaperColourAt($image, $x, $resultHeight - 1 - $y)
            .wallpaperColourAt($image, $resultWidth - 1 - $x, $resultHeight - 1 - $y)
        )->toBe($corners);

    unlink($path);
})->with([
    'panoramic, height rounded' => [6000, 1000, 1, [2560, 427], 'RGBW'],
    'tall portrait, width rounded' => [1000, 6000, 1, [427, 2560], 'RGBW'],
    'rotated by EXIF as well' => [4000, 1000, 6, [640, 2560], 'BRWG'],
]);

// Corners are listed top-left, top-right, bottom-left, bottom-right.
test('every EXIF orientation ends upright and the EXIF data is gone', function (int $orientation, array $size, string $corners) {
    $path = wallpaperTempFile(wallpaperWithOrientation(wallpaperEncode(wallpaperQuadrants(), 'imagejpeg'), $orientation));

    $bytes = (new WallpaperImageProcessor)->normalize($path);
    $image = imagecreatefromstring($bytes);
    [$width, $height] = [imagesx($image), imagesy($image)];

    expect([$width, $height])->toBe($size)
        ->and(
            wallpaperColourAt($image, intdiv($width, 4), intdiv($height, 4))
            .wallpaperColourAt($image, intdiv($width * 3, 4), intdiv($height, 4))
            .wallpaperColourAt($image, intdiv($width, 4), intdiv($height * 3, 4))
            .wallpaperColourAt($image, intdiv($width * 3, 4), intdiv($height * 3, 4))
        )->toBe($corners)
        ->and($bytes)->not->toContain('Exif');

    unlink($path);
})->with([
    '1 normal' => [1, [800, 400], 'RGBW'],
    '2 mirrored' => [2, [800, 400], 'GRWB'],
    '3 upside down' => [3, [800, 400], 'WBGR'],
    '4 flipped' => [4, [800, 400], 'BWRG'],
    '5 transposed' => [5, [400, 800], 'RBGW'],
    '6 quarter turn right' => [6, [400, 800], 'BRWG'],
    '7 transversed' => [7, [400, 800], 'WGBR'],
    '8 quarter turn left' => [8, [400, 800], 'GWRB'],
]);

test('the rotated fixture ends upright', function () {
    $image = imagecreatefromstring((new WallpaperImageProcessor)->normalize(base_path('tests/fixtures/wallpapers/rotated-orientation6.jpg')));

    expect([imagesx($image), imagesy($image)])->toBe([400, 800])
        ->and(wallpaperColourAt($image, 200, 100))->toBe('R')
        ->and(wallpaperColourAt($image, 200, 700))->toBe('B');
});

test('transparency survives, with and without downscaling', function (int $width) {
    $source = imagecreatetruecolor($width, 400);
    imagealphablending($source, false);
    imagesavealpha($source, true);
    imagefill($source, 0, 0, (int) imagecolorallocatealpha($source, 0, 0, 0, 127));
    $path = wallpaperTempFile(wallpaperEncode($source, 'imagepng'));

    $image = imagecreatefromstring((new WallpaperImageProcessor)->normalize($path));

    expect(imagecolorsforindex($image, (int) imagecolorat($image, 10, 10))['alpha'])->toBe(127);

    unlink($path);
})->with([800, 3200]);

test('a palette png is accepted', function () {
    $source = imagecreate(800, 400);
    imagecolorallocate($source, 230, 20, 20);
    $path = wallpaperTempFile(wallpaperEncode($source, 'imagepng'));

    $image = imagecreatefromstring((new WallpaperImageProcessor)->normalize($path));

    expect(wallpaperColourAt($image, 400, 200))->toBe('R');

    unlink($path);
});

test('anything appended to the picture is dropped by the re-encoding', function () {
    $payload = '<?php echo "polyglot-payload"; ?>';
    $path = wallpaperTempFile(wallpaperEncode(wallpaperQuadrants(), 'imagejpeg').$payload);

    expect((new WallpaperImageProcessor)->normalize($path))->not->toContain('polyglot-payload');

    unlink($path);
});

test('unusable files are refused with a reason', function (string $fixture, string $reason) {
    expect(wallpaperFailure(base_path("tests/fixtures/wallpapers/{$fixture}")))->toBe($reason);
})->with([
    'text renamed .jpg' => ['text.jpg', 'type'],
    'svg' => ['vector.svg', 'type'],
    'gif' => ['picture.gif', 'type'],
    'png with a forged header' => ['forged-header.png', 'decode'],
    'animated webp' => ['animated.webp', 'decode'],
]);

test('more than 16 megapixels is refused from the header alone', function () {
    $header = 'IHDR'.pack('NNCCCCC', 5000, 4000, 8, 2, 0, 0, 0);
    $path = wallpaperTempFile("\x89PNG\r\n\x1a\n".pack('N', 13).$header.pack('N', crc32($header)));

    expect(wallpaperFailure($path))->toBe('pixels');

    unlink($path);
});

test('a 12 megapixel photo is accepted at 128M with 40 MB already in use', function (int $width, int $height) {
    $path = wallpaperJpegHeader($width, $height);

    expect(wallpaperProcessorOn(128 * 1024 * 1024, 40 * 1024 * 1024)->inspect($path)['width'])->toBe($width);

    unlink($path);
})->with(['landscape' => [4000, 3000], 'portrait' => [3000, 4000]]);

test('a picture that cannot fit in 128M with 40 MB in use is refused', function (string $header, int $width, int $height) {
    $path = $header($width, $height);

    expect(wallpaperFailure($path, wallpaperProcessorOn(128 * 1024 * 1024, 40 * 1024 * 1024)))->toBe('memory');

    unlink($path);
})->with([
    '16 MP jpeg' => ['wallpaperJpegHeader', 4000, 4000],
    '12 MP png' => ['wallpaperHeader', 4000, 3000],
]);

// $peak is the largest processing step; 8 MiB of margin comes on top.
test('the memory budget accepts exactly what it needs and refuses one byte less', function (string $header, int $width, int $height, int $peak) {
    $path = $header($width, $height);
    $usage = 40 * 1024 * 1024;
    $limit = $usage + $peak + 8 * 1024 * 1024;

    expect(wallpaperProcessorOn($limit, $usage)->inspect($path)['height'])->toBe($height)
        ->and(wallpaperFailure($path, wallpaperProcessorOn($limit - 1, $usage)))->toBe('memory')
        ->and(wallpaperProcessorOn(-1, $usage)->inspect($path)['width'])->toBe($width);

    unlink($path);
})->with([
    // Rows are page-rounded: 4000 px = 16 KiB, 2560 px = 12 KiB.
    'downscaled landscape jpeg' => ['wallpaperJpegHeader', 4000, 3000, 49_152_000 + 23_592_960],
    'downscaled portrait jpeg' => ['wallpaperJpegHeader', 3000, 4000, 49_152_000 + 20_971_520],
    'rotated, not downscaled jpeg' => ['wallpaperJpegHeader', 2500, 2500, 2 * 30_720_000],
    'png raw rows while decoding' => ['wallpaperHeader', 2000, 1000, 8_192_000 + 8_000_000],
]);

test('the guard never accepts less memory than processing really allocates', function (string $kind, int $width, int $height, int $orientation) {
    $source = $kind === 'palette png' ? imagecreate($width, $height) : imagecreatetruecolor($width, $height);

    if ($kind === 'palette png') {
        imagecolorallocate($source, 10, 20, 30);
    }

    if ($kind === 'rgba png') {
        imagesavealpha($source, true);
    }

    $bytes = wallpaperEncode($source, match ($kind) {
        'jpeg' => 'imagejpeg',
        'webp' => 'imagewebp',
        default => 'imagepng',
    });
    $path = wallpaperTempFile($orientation === 1 ? $bytes : wallpaperWithOrientation($bytes, $orientation));
    unset($source, $bytes);

    memory_reset_peak_usage();
    $before = memory_get_usage();
    (new WallpaperImageProcessor)->normalize($path);
    $used = memory_get_peak_usage() - $before;

    // A server with one byte less than that to spare must say no.
    expect(wallpaperFailure($path, wallpaperProcessorOn($used - 1)))->toBe('memory');

    unlink($path);
})->with([
    '12 MP rotated jpeg' => ['jpeg', 4000, 3000, 6],
    '12 MP upside-down jpeg' => ['jpeg', 4000, 3000, 3],
    '12 MP rgb png' => ['rgb png', 4000, 3000, 1],
    '12 MP rgba png' => ['rgba png', 4000, 3000, 1],
    '12 MP palette png' => ['palette png', 4000, 3000, 1],
    '12 MP webp' => ['webp', 4000, 3000, 1],
    'rotated, not downscaled' => ['jpeg', 2500, 2500, 6],
]);

test('exif that cannot be read never refuses a picture', function (string $tiff) {
    $path = wallpaperTempFile(wallpaperWithExif(wallpaperEncode(wallpaperQuadrants(), 'imagejpeg'), $tiff));

    $info = getimagesizefromstring((new WallpaperImageProcessor)->normalize($path));

    expect([$info[0], $info[1]])->toBe([800, 400]);

    unlink($path);
})->with([
    'garbage' => ['this is not a tiff block'],
    'directory offset out of range' => ["II*\x00".pack('V', 0xFFFFFF)],
    'impossible entry count' => ["II*\x00".pack('V', 8).pack('v', 0xFFFF)],
]);

test('a broken tag beside the orientation keeps the picture and its rotation', function () {
    // Entry 1 has an illegal format code (PHP warns); entry 2 is Orientation 6.
    $tiff = "II*\x00".pack('V', 8).pack('v', 2)
        .pack('vvVV', 0x010F, 99, 1, 0)
        .pack('vvVvv', 0x0112, 3, 1, 6, 0)
        .pack('V', 0);
    $path = wallpaperTempFile(wallpaperWithExif(wallpaperEncode(wallpaperQuadrants(), 'imagejpeg'), $tiff));

    // The fixture is only meaningful if PHP really complains about it.
    expect(fn () => exif_read_data($path))->toThrow(ErrorException::class);

    $info = getimagesizefromstring((new WallpaperImageProcessor)->normalize($path));

    expect([$info[0], $info[1]])->toBe([400, 800]);

    unlink($path);
});

test('without the exif extension the picture is accepted as stored', function () {
    $info = getimagesizefromstring(
        wallpaperProcessorOn(missing: ['exif_read_data'])->normalize(base_path('tests/fixtures/wallpapers/rotated-orientation6.jpg')),
    );

    expect([$info[0], $info[1]])->toBe([800, 400]);
});

test('a GD build that cannot do the work refuses instead of crashing', function (string $missing) {
    $path = wallpaperTempFile(wallpaperEncode(wallpaperQuadrants(), 'imagejpeg'));

    expect(wallpaperFailure($path, wallpaperProcessorOn(missing: [$missing])))->toBe('storage');

    unlink($path);
})->with(['imagecreatefromjpeg', 'imagewebp', 'imagetypes']);
