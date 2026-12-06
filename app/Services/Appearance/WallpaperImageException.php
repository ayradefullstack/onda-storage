<?php

declare(strict_types=1);

namespace App\Services\Appearance;

use RuntimeException;
use Throwable;

/** A picture that cannot become a wallpaper. The reason is a lang key. */
final class WallpaperImageException extends RuntimeException
{
    /** Not a JPEG, PNG or WebP. */
    public const TYPE = 'type';

    /** More pixels than the server accepts. */
    public const PIXELS = 'pixels';

    /** Decoding it would exceed the PHP memory limit. */
    public const MEMORY = 'memory';

    /** Damaged, animated or otherwise unreadable. */
    public const DECODE = 'decode';

    /** This server cannot process pictures; shown as "could not be saved". */
    public const UNSUPPORTED = 'storage';

    /**
     * @param  self::TYPE|self::PIXELS|self::MEMORY|self::DECODE|self::UNSUPPORTED  $reason
     */
    public function __construct(public readonly string $reason, ?Throwable $previous = null)
    {
        parent::__construct("Wallpaper image rejected: {$reason}.", 0, $previous);
    }

    public function translationKey(): string
    {
        return 'appearance.'.$this->reason;
    }
}
