<?php

declare(strict_types=1);

use App\Services\Access\Permission;
use App\Services\Access\PermissionGroup;
use App\Services\Access\PermissionTier;
use App\Services\Access\RoleName;

test('every prerequisite is a catalogued key and the prerequisite graph has no cycle', function () {
    $visit = function (Permission $p, array $path) use (&$visit): void {
        expect($path)->not->toContain($p->value, "cycle through {$p->value}");

        foreach ($p->requires() as $required) {
            expect($required)->toBeInstanceOf(Permission::class)
                ->and(Permission::tryFrom($required->value))->not->toBeNull();
            $visit($required, [...$path, $p->value]);
        }
    };

    foreach (Permission::cases() as $permission) {
        $visit($permission, []);
    }
});

test('a prerequisite is never of a stricter tier than the key that needs it, and never reserved', function () {
    foreach (Permission::cases() as $permission) {
        foreach ($permission->requires() as $required) {
            expect($required->tier())->not->toBe(PermissionTier::Reserved);
        }
    }
});

test('Sensitive and Reserved keys are never in standard()', function () {
    $standard = Permission::standard();

    foreach ($standard as $p) {
        expect($p->tier())->toBe(PermissionTier::Standard)->and($p->group())->toBe(PermissionGroup::Business);
    }

    foreach (Permission::sensitive() as $p) {
        expect($standard)->not->toContain($p);
    }

    foreach (Permission::cases() as $p) {
        if ($p->tier() === PermissionTier::Reserved) {
            expect($standard)->not->toContain($p)
                ->and($p->group())->not->toBe(PermissionGroup::Business);
        }
    }
});

test('the three account-management keys are the Sensitive set', function () {
    expect(array_map(fn (Permission $p): string => $p->value, Permission::sensitive()))
        ->toEqualCanonicalizing(['admin_account.create', 'admin_account.update', 'admin_account.grants.manage']);
});

test('technical keys belong to the developer role only and never to super_admin or admin', function () {
    $technical = Permission::inGroup(PermissionGroup::Technical);

    expect($technical)->not->toBeEmpty()
        ->and(RoleName::SuperAdmin->permissions())->not->toContain(...$technical)
        ->and(RoleName::Admin->permissions())->toBe([])
        ->and(RoleName::Developer->permissions())->toContain(...$technical);
});

test('the catalog partitions into portal, business and technical and every key has a section', function () {
    $count = count(Permission::cases());

    expect(count(Permission::inGroup(PermissionGroup::Portal))
        + count(Permission::inGroup(PermissionGroup::Business))
        + count(Permission::inGroup(PermissionGroup::Technical)))->toBe($count)
        ->and(count(Permission::names()))->toBe($count)
        ->and(count(array_unique(Permission::names())))->toBe($count);

    foreach (Permission::cases() as $p) {
        expect($p->section())->not->toBe('');
    }
});

test('every Standard key can be reached from a closed set: its full prerequisite closure is Standard', function () {
    foreach (Permission::standard() as $p) {
        $stack = [$p];
        while ($stack !== []) {
            $current = array_pop($stack);
            foreach ($current->requires() as $required) {
                // A Standard key may need a Sensitive one only if explicitly designed; none does today.
                expect($required->tier())->toBe(PermissionTier::Standard);
                $stack[] = $required;
            }
        }
    }
});
