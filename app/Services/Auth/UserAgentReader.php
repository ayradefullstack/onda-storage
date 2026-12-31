<?php

declare(strict_types=1);

namespace App\Services\Auth;

/**
 * Browser and system names from a User-Agent header, for display only. The
 * header is chosen by the client: never decide anything from it.
 */
final class UserAgentReader
{
    /** Order matters: most browsers also claim to be Chrome or Safari. */
    private const BROWSERS = [
        'Edge' => '#Edg(?:e|A|iOS)?/(\d+)#',
        'Opera' => '#(?:OPR|Opera)/(\d+)#',
        'Samsung Internet' => '#SamsungBrowser/(\d+)#',
        'Firefox' => '#(?:Firefox|FxiOS)/(\d+)#',
        'Chrome' => '#(?:Chrome|CriOS)/(\d+)#',
        'Safari' => '#Version/(\d+)[\d.]* .*Safari/#',
    ];

    private const SYSTEMS = [
        'Windows' => '/Windows/',
        'Android' => '/Android/',
        'iOS' => '/iPhone|iPad|iPod/',
        'macOS' => '/Mac OS X|Macintosh/',
        'ChromeOS' => '/CrOS/',
        'Linux' => '/Linux/',
    ];

    /**
     * @return array{browser: string|null, system: string|null}
     */
    public static function read(?string $userAgent): array
    {
        $browser = null;
        $system = null;

        foreach (self::BROWSERS as $name => $pattern) {
            if (preg_match($pattern, (string) $userAgent, $m) === 1) {
                $browser = "{$name} {$m[1]}";
                break;
            }
        }

        foreach (self::SYSTEMS as $name => $pattern) {
            if (preg_match($pattern, (string) $userAgent) === 1) {
                $system = $name;
                break;
            }
        }

        return ['browser' => $browser, 'system' => $system];
    }
}
