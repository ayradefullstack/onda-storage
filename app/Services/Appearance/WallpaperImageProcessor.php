<?php

declare(strict_types=1);

namespace App\Services\Appearance;

use ErrorException;
use GdImage;
use Illuminate\Support\Facades\Log;
use Throwable;
use ValueError;

/**
 * Turns an uploaded picture into the only thing that is ever stored: a freshly
 * encoded WebP of bounded size. Re-encoding drops EXIF / XMP / ICC data and
 * anything appended to the original file.
 */
class WallpaperImageProcessor
{
    public const MAX_PIXELS = 16_000_000;

    public const MAX_LONG_EDGE = 2560;

    private const QUALITY = 80;

    private const MEMORY_MARGIN_BYTES = 8 * 1024 * 1024;

    /**
     * Header-only checks, run before any pixel is decoded.
     *
     * @return array{type: int, width: int, height: int}
     *
     * @throws WallpaperImageException
     */
    public function inspect(string $path): array
    {
        try {
            $info = getimagesize($path);
        } catch (ErrorException|ValueError $e) {
            throw new WallpaperImageException(WallpaperImageException::DECODE, $e);
        }

        if ($info === false || ! in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) {
            throw new WallpaperImageException(WallpaperImageException::TYPE);
        }

        [$width, $height, $type] = $info;

        if ($width < 1 || $height < 1) {
            throw new WallpaperImageException(WallpaperImageException::DECODE);
        }

        if ($width * $height > self::MAX_PIXELS) {
            throw new WallpaperImageException(WallpaperImageException::PIXELS);
        }

        $this->assertSupported($type);
        $this->assertMemoryFor($type, $width, $height);

        return ['type' => $type, 'width' => $width, 'height' => $height];
    }

    /**
     * @return string the WebP bytes
     *
     * @throws WallpaperImageException
     */
    public function normalize(string $path): string
    {
        $type = $this->inspect($path)['type'];

        try {
            // Scale first, so the large source is released before the EXIF
            // rotation allocates another image (GdImage memory is freed as
            // soon as its last reference is replaced).
            $image = $this->decode($path, $type);
            $image = $this->downscale($image);
            $image = $this->orient($image, $this->orientation($path, $type));

            return $this->encode($image);
        } catch (ErrorException|ValueError $e) {
            throw new WallpaperImageException(WallpaperImageException::DECODE, $e);
        }
    }

    /** The PHP memory limit in bytes; -1 means unlimited. */
    protected function memoryLimit(): int
    {
        return ini_parse_quantity((string) ini_get('memory_limit'));
    }

    /** Memory already used by this PHP process, in bytes. */
    protected function memoryUsage(): int
    {
        return memory_get_usage();
    }

    /** Whether this PHP build has the function (GD and EXIF vary by host). */
    protected function hasFunction(string $name): bool
    {
        return function_exists($name);
    }

    /** A server whose GD cannot read this type, or write WebP, refuses it. */
    private function assertSupported(int $type): void
    {
        $decoder = match ($type) {
            IMAGETYPE_JPEG => 'imagecreatefromjpeg',
            IMAGETYPE_PNG => 'imagecreatefrompng',
            default => 'imagecreatefromwebp',
        };

        if (! $this->hasFunction($decoder)
            || ! $this->hasFunction('imagewebp')
            || ! $this->hasFunction('imagetypes')
            || (imagetypes() & IMG_WEBP) === 0) {
            Log::error('wallpaper.gd_unsupported', ['decoder' => $decoder]);

            throw new WallpaperImageException(WallpaperImageException::UNSUPPORTED);
        }
    }

    /**
     * Refuses a picture whose largest processing step would not fit. Each
     * earlier image is released before the next step, so the steps are
     * compared, not added up.
     */
    private function assertMemoryFor(int $type, int $width, int $height): void
    {
        $limit = $this->memoryLimit();

        if ($limit <= 0) {
            return;
        }

        [$resultWidth, $resultHeight] = $this->targetSize($width, $height);
        $source = $this->imageBytes($width, $height);
        $result = $this->imageBytes($resultWidth, $resultHeight);
        // Only a JPEG carries an orientation that may call for a rotated copy.
        $rotated = $type === IMAGETYPE_JPEG ? $this->imageBytes($resultHeight, $resultWidth) : 0;

        $peak = max(
            // Decoding: libpng also holds all the raw rows beside the image.
            $source + ($type === IMAGETYPE_PNG ? $width * $height * 4 : 0),
            // Downscaling: the source and its smaller copy.
            $resultWidth === $width && $resultHeight === $height ? 0 : $source + $result,
            // Rotating: the picture and its rotated copy.
            $rotated === 0 ? 0 : $result + $rotated,
            // Encoding: the picture and the WebP encoder's pixel buffer.
            max($result, $rotated) + $resultWidth * $resultHeight * 4,
        );

        if ($peak + self::MEMORY_MARGIN_BYTES > $limit - $this->memoryUsage()) {
            throw new WallpaperImageException(WallpaperImageException::MEMORY);
        }
    }

    /**
     * What a truecolor GdImage really costs: 4 bytes per pixel, each row
     * handed out by PHP in whole 4 KiB pages.
     */
    private function imageBytes(int $width, int $height): int
    {
        return intdiv($width * 4 + 4095, 4096) * 4096 * $height;
    }

    private function decode(string $path, int $type): GdImage
    {
        $image = match ($type) {
            IMAGETYPE_JPEG => imagecreatefromjpeg($path),
            IMAGETYPE_PNG => imagecreatefrompng($path),
            default => imagecreatefromwebp($path),
        };

        $image = $this->ensure($image);

        // A palette PNG cannot be encoded as WebP; no-op on truecolor.
        imagepalettetotruecolor($image);

        return $this->keepAlpha($image);
    }

    /**
     * The size after bringing the long edge down to MAX_LONG_EDGE.
     *
     * @return array{int<1, max>, int<1, max>}
     */
    private function targetSize(int $width, int $height): array
    {
        $ratio = min(1, self::MAX_LONG_EDGE / max($width, $height));

        return [max(1, (int) round($width * $ratio)), max(1, (int) round($height * $ratio))];
    }

    private function downscale(GdImage $image): GdImage
    {
        $width = imagesx($image);
        $height = imagesy($image);

        if (max($width, $height) <= self::MAX_LONG_EDGE) {
            return $image;
        }

        [$newWidth, $newHeight] = $this->targetSize($width, $height);

        // imagecopyresampled() needs only the target; imagescale() would also
        // allocate an intermediate image.
        $target = $this->keepAlpha($this->ensure(imagecreatetruecolor($newWidth, $newHeight)));

        if (! imagecopyresampled($target, $image, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height)) {
            throw new WallpaperImageException(WallpaperImageException::DECODE);
        }

        return $target;
    }

    /**
     * The EXIF Orientation tag (JPEG only); 1 means "already upright".
     * Orientation is cosmetic: unreadable EXIF never refuses a picture.
     */
    private function orientation(string $path, int $type): int
    {
        if ($type !== IMAGETYPE_JPEG || ! $this->hasFunction('exif_read_data')) {
            return 1;
        }

        try {
            // Silenced on purpose: cameras often write tags PHP warns about,
            // while the rest of the data (Orientation included) is returned.
            $exif = @exif_read_data($path);
        } catch (Throwable) {
            return 1;
        }

        return is_array($exif) ? (int) ($exif['Orientation'] ?? 1) : 1;
    }

    private function orient(GdImage $image, int $orientation): GdImage
    {
        // imagerotate() turns counter-clockwise: -90 is a quarter turn right.
        [$flip, $angle] = match ($orientation) {
            2 => [IMG_FLIP_HORIZONTAL, 0],
            3 => [null, 180],
            4 => [IMG_FLIP_VERTICAL, 0],
            5 => [IMG_FLIP_HORIZONTAL, 90],
            6 => [null, -90],
            7 => [IMG_FLIP_HORIZONTAL, -90],
            8 => [null, 90],
            default => [null, 0],
        };

        if ($flip !== null) {
            imageflip($image, $flip);
        }

        if ($angle === 0) {
            return $image;
        }

        return $this->keepAlpha($this->ensure(imagerotate($image, $angle, 0)));
    }

    private function encode(GdImage $image): string
    {
        ob_start();

        try {
            $encoded = imagewebp($image, null, self::QUALITY);
            $bytes = (string) ob_get_contents();
        } finally {
            ob_end_clean();
        }

        if (! $encoded || $bytes === '') {
            throw new WallpaperImageException(WallpaperImageException::DECODE);
        }

        return $bytes;
    }

    private function keepAlpha(GdImage $image): GdImage
    {
        imagealphablending($image, false);
        imagesavealpha($image, true);

        return $image;
    }

    private function ensure(GdImage|false $image): GdImage
    {
        if ($image === false) {
            throw new WallpaperImageException(WallpaperImageException::DECODE);
        }

        return $image;
    }
}
