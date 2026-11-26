<?php

declare(strict_types=1);

// Access-control wording: who did it, and why a permission change was refused.
// The staff-facing labels of the permissions themselves live in
// resources/js/locales/*.json (permissions.keys.*).

return [
    // Shown instead of a developer's identity to staff who may not see it.
    'masked_actor' => 'ONDA team',

    'empty' => [
        'title' => 'No permissions assigned yet',
        'body' => 'Your account is active but has no permissions. Contact a super administrator to get access.',
    ],

    'errors' => [
        // ONE text for every refusal (unknown, reserved, rank, equal set, not held):
        // it must not reveal which rule was hit.
        'grant_rejected' => 'This permission change cannot be applied.',
        // :permission is the permission key that is missing.
        'requires_missing' => 'This selection also requires the permission ":permission".',
    ],
];
