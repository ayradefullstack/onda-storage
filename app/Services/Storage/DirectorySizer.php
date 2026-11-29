<?php

declare(strict_types=1);

namespace App\Services\Storage;

/**
 * Adds up logical file sizes under a directory. Reads metadata only: no file
 * is opened, and no name leaves this class.
 *
 * One instance per measurement. It remembers every directory it walked and
 * every multiply-linked file it counted, so later calls never count the same
 * bytes again: nested or repeated roots and hard links count once.
 *
 * Symbolic links and Windows junctions are never followed (`public/storage`
 * points at a directory that is walked as itself).
 */
final class DirectorySizer
{
    /** @var array<string, true> canonical directories already walked */
    private array $walked = [];

    /** @var array<string, true> "device:inode" of hard-linked files counted */
    private array $linked = [];

    /** @var array<string, true> canonical paths counted elsewhere */
    private array $excluded = [];

    /** A file another category counts (the SQLite database file). */
    public function exclude(string $path): void
    {
        $real = realpath($path);

        if ($real !== false) {
            $this->excluded[self::key($real)] = true;
        }
    }

    /**
     * @param  string  $directory  a canonical (realpath) directory
     *
     * @throws StorageMeasurementFailed when anything under it cannot be read
     */
    public function size(string $directory): int
    {
        $total = 0;
        $pending = [$directory];

        while ($pending !== []) {
            $current = array_pop($pending);
            $key = self::key($current);

            if (isset($this->walked[$key])) {
                continue;
            }

            $this->walked[$key] = true;

            $handle = @opendir($current);

            if ($handle === false) {
                // Gone since it was listed (a temp directory): nothing there.
                clearstatcache(true, $current);

                if ($current !== $directory && ! file_exists($current)) {
                    continue;
                }

                throw new StorageMeasurementFailed("Unreadable directory: {$current}");
            }

            try {
                while (($name = readdir($handle)) !== false) {
                    if ($name === '.' || $name === '..') {
                        continue;
                    }

                    $path = rtrim($current, '/\\').DIRECTORY_SEPARATOR.$name;
                    clearstatcache(true, $path);

                    if (is_link($path)) {
                        continue;
                    }

                    $stat = @lstat($path);

                    if ($stat === false) {
                        $this->assertVanished($current, $name);

                        continue;
                    }

                    if (is_dir($path)) {
                        // A junction resolves somewhere else than its own path.
                        $real = realpath($path);

                        if ($real !== false && self::key($real) === self::key($path)) {
                            $pending[] = $path;
                        }

                        continue;
                    }

                    // Not a regular file: a junction PHP reports as neither
                    // file nor directory, a socket, a pipe.
                    if (! is_file($path) || isset($this->excluded[self::key($path)])) {
                        continue;
                    }

                    if ($stat['nlink'] > 1 && $stat['ino'] > 0) {
                        $identity = $stat['dev'].':'.$stat['ino'];

                        if (isset($this->linked[$identity])) {
                            continue;
                        }

                        $this->linked[$identity] = true;
                    }

                    $total += $stat['size'];
                }
            } finally {
                closedir($handle);
            }
        }

        return $total;
    }

    /** A temp file may disappear mid-walk; one that is still listed may not be skipped. */
    private function assertVanished(string $directory, string $name): void
    {
        if (in_array($name, @scandir($directory) ?: [$name], true)) {
            throw new StorageMeasurementFailed("Unreadable entry in: {$directory}");
        }
    }

    /** Comparable form of a path: one separator, case-folded on Windows. */
    public static function key(string $path): string
    {
        $path = rtrim(str_replace('\\', '/', $path), '/');

        return PHP_OS_FAMILY === 'Windows' ? mb_strtolower($path) : $path;
    }
}
