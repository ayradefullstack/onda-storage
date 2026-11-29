<?php

declare(strict_types=1);

namespace App\Services\Navigation;

use App\Models\CollegeOeuvreFile;
use App\Models\Oeuvre;
use App\Models\RegisterType;
use App\Models\RegisterTypeCollege;
use App\Models\RegisterTypeMember;
use App\Models\TypeGestion;
use App\Models\User;
use App\Services\Access\Permission;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The number beside each staff sidebar entry: the unfiltered default total of
 * the list it opens.
 *
 * - `authors`: the Authors list (authors who are not also staff);
 * - `oeuvres`: the Works list, which hides drafts unless they are asked for;
 * - `types`, `gestions`, `colleges`, `membres`, `documents`: every row of the
 *   reference table, retired ones included — the admin's inventory.
 *
 * Soft-deleted rows are never counted. A key exists only when the account may
 * list that destination, and every permitted total comes from ONE statement,
 * computed at most once per request.
 */
final class StaffNavCounts
{
    private const ATTRIBUTE = 'staff_nav_counts';

    /** @return array<string, int> */
    public function for(Request $request): array
    {
        $user = $request->user();

        // The lists are behind `verified` and `staff`: no one else gets a count.
        if (! $user instanceof User || ! $user->isStaff() || ! $user->hasVerifiedEmail()) {
            return [];
        }

        /** @var array<string, int>|null $counts */
        $counts = $request->attributes->get(self::ATTRIBUTE);

        if ($counts === null) {
            $counts = $this->count($user);
            $request->attributes->set(self::ATTRIBUTE, $counts);
        }

        return $counts;
    }

    /** @return array<string, int> */
    private function count(User $user): array
    {
        $query = DB::query();
        $keys = [];

        foreach ($this->sources() as $key => [$permission, $list]) {
            if ($user->can($permission->value)) {
                $query->selectSub($list()->toBase()->selectRaw('count(*)'), $key);
                $keys[] = $key;
            }
        }

        if ($keys === []) {
            return [];
        }

        $row = (array) $query->first();
        $counts = [];

        foreach ($keys as $key) {
            $counts[$key] = (int) $row[$key];
        }

        return $counts;
    }

    /** @return array<string, array{Permission, \Closure(): Builder<covariant \Illuminate\Database\Eloquent\Model>}> */
    private function sources(): array
    {
        return [
            'authors' => [Permission::AUTHORS_LIST, fn (): Builder => User::query()->listedAuthors()],
            'oeuvres' => [Permission::OEUVRE_LIST, fn (): Builder => Oeuvre::query()->excludingDrafts()],
            'types' => [Permission::REFERENTIEL_TYPES_LIST, fn (): Builder => RegisterType::query()],
            'gestions' => [Permission::REFERENTIEL_GESTIONS_LIST, fn (): Builder => TypeGestion::query()],
            'colleges' => [Permission::REFERENTIEL_COLLEGES_LIST, fn (): Builder => RegisterTypeCollege::query()],
            'membres' => [Permission::REFERENTIEL_MEMBERS_LIST, fn (): Builder => RegisterTypeMember::query()],
            'documents' => [Permission::REFERENTIEL_DOCUMENTS_LIST, fn (): Builder => CollegeOeuvreFile::query()],
        ];
    }
}
