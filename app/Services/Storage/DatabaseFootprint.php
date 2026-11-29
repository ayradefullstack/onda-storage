<?php

declare(strict_types=1);

namespace App\Services\Storage;

use Illuminate\Database\Connection;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Size of the application's OWN database (the default connection), never of
 * the server or of another schema on it.
 *
 * MySQL/MariaDB: data plus indexes of this schema's tables. Binary logs, redo
 * logs and other server-wide files are not attributable and are not counted.
 */
class DatabaseFootprint
{
    /** @throws StorageMeasurementFailed */
    public function bytes(): int
    {
        $connection = DB::connection();

        $bytes = match ($connection->getDriverName()) {
            'mysql', 'mariadb' => $this->mysql($connection),
            'sqlite' => $this->sqlite($connection),
            'pgsql' => $this->scalar($connection, 'select pg_database_size(current_database()) as bytes'),
            default => null,
        };

        if ($bytes === null || $bytes <= 0) {
            throw new StorageMeasurementFailed('The database size is not available.');
        }

        return $bytes;
    }

    /**
     * Database files that may sit inside a walked directory (SQLite): the
     * walk must skip them, bytes() already counts them.
     *
     * @return list<string>
     */
    public function files(): array
    {
        $file = $this->sqliteFile(DB::connection());

        return $file === null
            ? []
            : [$file, $file.'-wal', $file.'-shm', $file.'-journal'];
    }

    private function mysql(Connection $connection): ?int
    {
        try {
            // MySQL 8 caches these statistics for a day by default.
            $connection->statement('SET SESSION information_schema_stats_expiry = 0');
        } catch (Throwable) {
            // MariaDB has no such variable, and needs none.
        }

        return $this->scalar(
            $connection,
            'select sum(data_length + index_length) as bytes from information_schema.tables where table_schema = ?',
            [$connection->getDatabaseName()],
        );
    }

    private function sqlite(Connection $connection): ?int
    {
        $pages = $this->scalar($connection, 'pragma page_count', [], 'page_count');
        $size = $this->scalar($connection, 'pragma page_size', [], 'page_size');

        if ($pages === null || $size === null) {
            return null;
        }

        $bytes = $pages * $size;
        $file = $this->sqliteFile($connection);

        foreach ($file === null ? [] : [$file.'-wal', $file.'-shm'] as $sidecar) {
            clearstatcache(true, $sidecar);
            $bytes += is_file($sidecar) ? (int) filesize($sidecar) : 0;
        }

        return $bytes;
    }

    private function sqliteFile(Connection $connection): ?string
    {
        if ($connection->getDriverName() !== 'sqlite') {
            return null;
        }

        $file = $connection->getDatabaseName();

        return is_file($file) ? $file : null;
    }

    /** @param  array<int, mixed>  $bindings */
    private function scalar(Connection $connection, string $sql, array $bindings = [], string $column = 'bytes'): ?int
    {
        $row = (array) $connection->selectOne($sql, $bindings);
        // MySQL 8 may return the column in either case.
        $value = array_change_key_case($row)[$column] ?? null;

        return is_numeric($value) ? (int) $value : null;
    }
}
