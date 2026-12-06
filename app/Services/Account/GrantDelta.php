<?php

declare(strict_types=1);

namespace App\Services\Account;

/**
 * A requested permission change: keys to add, keys to remove, and the
 * "select all assignable" flag (expanded server-side, never trusted as a list).
 */
final readonly class GrantDelta
{
    /**
     * @param  list<string>  $grant
     * @param  list<string>  $revoke
     */
    public function __construct(
        public array $grant = [],
        public array $revoke = [],
        public bool $grantAllAssignable = false,
    ) {}

    public function isEmpty(): bool
    {
        return $this->grant === [] && $this->revoke === [] && ! $this->grantAllAssignable;
    }
}
