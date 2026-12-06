<?php

declare(strict_types=1);

namespace App\Services\Storage;

/**
 * WHERE ONDA's bytes are: the deployment paths and local disks of this
 * installation, and nothing else on the hosting account.
 *
 * - managed files: `storage/` (logs, cache, sessions, private and public
 *   disks, wallpapers) and the root of every `local` disk, including the
 *   vault, incoming, work and variants disks outside the project;
 * - application: the project directory and the public directory (they may
 *   differ on cPanel), minus whatever is already a managed file.
 *
 * Roots may nest or repeat: DirectorySizer counts a directory once.
 */
final readonly class StorageInventory
{
    /** Disks that must exist: a missing one (unmounted, unset) is unknown, not empty. */
    private const REQUIRED_DISKS = ['vault', 'incoming', 'work', 'variants'];

    /**
     * @param  list<array{path: string, required: bool}>  $fileRoots
     * @param  list<string>  $applicationRoots  the first one is the project directory
     */
    public function __construct(
        public array $fileRoots,
        public array $applicationRoots,
    ) {}

    public static function fromConfig(): self
    {
        $fileRoots = [['path' => storage_path(), 'required' => true]];

        /** @var array<string, array<string, mixed>> $disks */
        $disks = (array) config('filesystems.disks', []);

        foreach ($disks as $name => $disk) {
            if (($disk['driver'] ?? null) !== 'local') {
                continue;
            }

            $required = in_array($name, self::REQUIRED_DISKS, true);
            $root = (string) ($disk['root'] ?? '');

            if ($root === '' && ! $required) {
                continue;
            }

            // An unset required root stays in the list as '' and fails.
            $fileRoots[] = ['path' => $root, 'required' => $required];
        }

        foreach (self::REQUIRED_DISKS as $name) {
            if (! isset($disks[$name])) {
                $fileRoots[] = ['path' => '', 'required' => true];
            }
        }

        return new self($fileRoots, [base_path(), public_path()]);
    }
}
