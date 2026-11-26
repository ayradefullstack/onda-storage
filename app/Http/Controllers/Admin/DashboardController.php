<?php

declare(strict_types=1);

namespace App\Http\Controllers\Admin;

use App\Enums\Oeuvre\StatusEnum as OeuvreStatus;
use App\Http\Controllers\Controller;
use App\Models\Language;
use App\Models\Oeuvre;
use App\Models\User;
use App\Services\Access\AccountVisibility;
use App\Services\Access\Permission;
use App\Services\Access\RoleName;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The staff landing page. It carries ONLY counters, and a counter exists
 * only when the actor holds the matching `.list` permission: an account with
 * no grants gets `widgets: []` and no business data at all.
 */
final class DashboardController extends Controller
{
    public function __invoke(Request $request): Response
    {
        /** @var User $user */
        $user = $request->user();

        $widgets = [];

        if ($user->can(Permission::OEUVRE_LIST->value)) {
            $widgets[] = [
                'key' => 'oeuvres_to_review',
                'count' => Oeuvre::query()
                    ->whereIn('status', [OeuvreStatus::SUBMITTED, OeuvreStatus::UNDER_REVIEW])
                    ->count(),
            ];
        }

        if ($user->can(Permission::AUTHORS_LIST->value)) {
            $widgets[] = [
                'key' => 'authors',
                'count' => User::query()
                    ->role(RoleName::Author->value)
                    ->whereDoesntHave('roles', fn ($q) => $q->whereIn('name', RoleName::staffNames()))
                    ->count(),
            ];
        }

        if ($user->can(Permission::LANGUAGE_LIST->value)) {
            $widgets[] = ['key' => 'languages', 'count' => Language::query()->count()];
        }

        if ($user->can(Permission::ADMIN_ACCOUNT_LIST->value)) {
            $widgets[] = [
                'key' => 'admin_accounts',
                'count' => AccountVisibility::scope(User::query(), $user)->count(),
            ];
        }

        return Inertia::render('admin/Dashboard', ['widgets' => $widgets]);
    }
}
