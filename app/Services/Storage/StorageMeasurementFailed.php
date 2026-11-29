<?php

declare(strict_types=1);

namespace App\Services\Storage;

use RuntimeException;

/**
 * A source of the platform usage could not be read completely. The caller
 * keeps the previous snapshot: a partial total is never stored.
 */
final class StorageMeasurementFailed extends RuntimeException {}
