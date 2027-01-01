<?php

declare(strict_types=1);

namespace App\Services\Auth;

use Illuminate\Support\Facades\DB;

/**
 * Approximate place of an IP address, from the local `ip_locations` table
 * only. Unknown is a normal answer (the table may be empty).
 */
class IpLocator
{
    /**
     * @return array{country_code: string|null, city: string|null}
     */
    public function locate(?string $ip): array
    {
        $key = $this->isPrivate($ip) ? null : self::key((string) $ip);
        $row = $key === null ? null : DB::table('ip_locations')
            ->where('range_start', '<=', $key)
            ->orderByDesc('range_start')
            ->first();

        if ($row === null || $row->range_end < $key) {
            return ['country_code' => null, 'city' => null];
        }

        return ['country_code' => $row->country_code, 'city' => $row->city];
    }

    /** A local-network, loopback or otherwise non-public address. */
    public function isPrivate(?string $ip): bool
    {
        return $ip !== null
            && filter_var($ip, FILTER_VALIDATE_IP) !== false
            && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false;
    }

    /** 32 hex digits that sort in address order; null when not an IP. */
    public static function key(string $ip): ?string
    {
        if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
            return null;
        }

        $hex = bin2hex((string) inet_pton($ip));

        return strlen($hex) === 8 ? str_repeat('0', 20).'ffff'.$hex : $hex;
    }
}
