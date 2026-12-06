<?php

declare(strict_types=1);

namespace App\Services\Storage;

use Throwable;

/**
 * Measures what ONDA occupies: its database, its deployed code and the files
 * it manages. Expensive (a filesystem walk): only `onda:storage:measure`
 * calls it, never a web request.
 *
 * All or nothing: any source that cannot be read throws, so a total is never
 * silently short.
 */
class StorageUsageCollector
{
    public function __construct(
        private readonly DatabaseFootprint $database,
        private readonly ?StorageInventory $inventory = null,
    ) {}

    /** @throws StorageMeasurementFailed */
    public function collect(): StorageSnapshot
    {
        $inventory = $this->inventory ?? StorageInventory::fromConfig();

        try {
            $databaseBytes = $this->database->bytes();
            $databaseFiles = $this->database->files();
        } catch (StorageMeasurementFailed $e) {
            throw $e;
        } catch (Throwable $e) {
            throw new StorageMeasurementFailed('The database size is not available.', previous: $e);
        }

        $project = realpath($inventory->applicationRoots[0] ?? '');

        if ($project === false) {
            throw new StorageMeasurementFailed('The application directory cannot be resolved.');
        }

        $sizer = new DirectorySizer;

        foreach ($databaseFiles as $file) {
            $sizer->exclude($file);
        }

        // Managed files first: the application walk then skips them.
        $filesBytes = 0;

        foreach ($inventory->fileRoots as $root) {
            $directory = $this->resolve($root['path'], $root['required']);

            if ($directory === null) {
                continue;
            }

            $this->assertDoesNotContain($directory, $project, orEquals: true);

            $filesBytes += $sizer->size($directory);
        }

        $applicationBytes = 0;

        foreach ($inventory->applicationRoots as $root) {
            $directory = $this->resolve($root, true);

            if ($directory === null) {
                continue;
            }

            $this->assertDoesNotContain($directory, $project, orEquals: false);

            $applicationBytes += $sizer->size($directory);
        }

        return new StorageSnapshot($databaseBytes, $applicationBytes, $filesBytes);
    }

    /** @return string|null the canonical directory; null for an absent optional one */
    private function resolve(string $path, bool $required): ?string
    {
        $real = $path === '' ? false : realpath($path);

        if ($real !== false && is_dir($real)) {
            return $real;
        }

        if (! $required && ($path === '' || ! file_exists($path))) {
            return null;
        }

        throw new StorageMeasurementFailed(
            $path === '' ? 'A storage disk has no root.' : "Missing storage directory: {$path}",
        );
    }

    /**
     * A root above the project (`/`, a home directory) would measure other
     * hosting accounts or sites: refuse it.
     */
    private function assertDoesNotContain(string $root, string $project, bool $orEquals): void
    {
        $above = DirectorySizer::key($root);
        $below = DirectorySizer::key($project);

        if (str_starts_with($below.'/', $above.'/') && ($orEquals || $above !== $below)) {
            throw new StorageMeasurementFailed("Refusing to measure a directory that contains the application: {$root}");
        }
    }
}
