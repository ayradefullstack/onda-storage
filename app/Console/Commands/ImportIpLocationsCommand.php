<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Auth\IpLocator;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Replaces `ip_locations` with a DB-IP Lite CSV already on this machine
 * (country: start,end,CC — city: start,end,continent,CC,region,city,lat,lon).
 * Downloads nothing. One transaction: a bad file leaves the old data.
 */
final class ImportIpLocationsCommand extends Command
{
    private const BATCH = 1000;

    protected $signature = 'onda:ip-locations:import {file : DB-IP Lite country or city CSV, plain or .gz}';

    protected $description = 'Import the offline IP ranges used to show where a login came from';

    public function handle(): int
    {
        $file = (string) $this->argument('file');

        if (! is_file($file)) {
            $this->error('File not found.');

            return self::FAILURE;
        }

        $handle = fopen(str_ends_with($file, '.gz') ? 'compress.zlib://'.$file : $file, 'rb');

        if ($handle === false) {
            $this->error('The file could not be opened.');

            return self::FAILURE;
        }

        try {
            $count = DB::transaction(function () use ($handle): int {
                DB::table('ip_locations')->delete();
                $count = 0;
                $batch = [];

                while (($line = fgetcsv($handle, null, ',', '"', '')) !== false) {
                    $row = $this->row($line);

                    if ($row === null) {
                        continue;
                    }

                    $batch[] = $row;
                    $count++;

                    if (count($batch) === self::BATCH) {
                        DB::table('ip_locations')->insert($batch);
                        $batch = [];
                    }
                }

                DB::table('ip_locations')->insert($batch);

                if ($count === 0) {
                    throw new \RuntimeException('No IP range found: is this a DB-IP Lite country or city CSV?');
                }

                return $count;
            });
        } catch (\RuntimeException $e) {
            $this->error($e->getMessage());

            return self::FAILURE;
        } finally {
            fclose($handle);
        }

        $this->info("{$count} IP ranges imported.");

        return self::SUCCESS;
    }

    /**
     * @param  array<int, string|null>  $line
     * @return array{range_start: string, range_end: string, country_code: string, city: string|null}|null
     */
    private function row(array $line): ?array
    {
        $isCity = count($line) >= 6;
        $start = IpLocator::key((string) ($line[0] ?? ''));
        $end = IpLocator::key((string) ($line[1] ?? ''));
        $country = strtoupper((string) ($line[$isCity ? 3 : 2] ?? ''));

        // ZZ is DB-IP's "not allocated".
        if ($start === null || $end === null || preg_match('/^[A-Z]{2}$/', $country) !== 1 || $country === 'ZZ') {
            return null;
        }

        $city = $isCity ? mb_substr(trim((string) $line[5]), 0, 120) : '';

        return ['range_start' => $start, 'range_end' => $end, 'country_code' => $country, 'city' => $city === '' ? null : $city];
    }
}
