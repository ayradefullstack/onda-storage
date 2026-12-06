<?php

declare(strict_types=1);

namespace App\Http\Controllers\Admin\Account;

use App\Http\Controllers\Concerns\ResolvesPerPage;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\Account\StoreAdminAccountRequest;
use App\Http\Requests\Admin\Account\UpdateAdminAccountRequest;
use App\Models\AccountAuditLog;
use App\Models\AccountInvitation;
use App\Models\User;
use App\Services\Access\AccessReader;
use App\Services\Access\AccountVisibility;
use App\Services\Access\ActorLabel;
use App\Services\Access\Permission;
use App\Services\Access\PermissionGroup;
use App\Services\Access\RoleName;
use App\Services\Account\AccountAuthority;
use App\Services\Account\AdminAccountService;
use App\Services\Account\PermissionCatalogView;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Staff accounts as seen by the people who manage them. Every list, count and
 * detail is filtered through AccountVisibility: a viewer never receives a row
 * (or a count) for a role they may not see.
 */
final class AdminAccountController extends Controller
{
    use ResolvesPerPage;

    private const PER_PAGE = 25;

    private const HISTORY_LIMIT = 50;

    public function index(Request $request): Response
    {
        $viewer = $this->viewer($request);
        Gate::forUser($viewer)->authorize('viewAny', User::class);

        $search = trim((string) $request->string('search'));
        $requestedRole = RoleName::tryFrom((string) $request->string('role'));
        $visibleRoles = AccountVisibility::visibleRoles($viewer);

        $query = AccountVisibility::scope(User::query(), $viewer)
            ->with('roles');

        if ($requestedRole !== null && in_array($requestedRole, RoleName::staff(), true)) {
            if (in_array($requestedRole, $visibleRoles, true)) {
                $query->whereHas('roles', fn ($q) => $q->where('roles.name', $requestedRole->value));
            } else {
                // A role the viewer may not see yields nothing, never a hint.
                $query->whereRaw('1 = 0');
            }
        }

        if ($search !== '') {
            $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search).'%';
            $query->where(fn ($q) => $q->where('users.name', 'like', $like)->orWhere('users.email', 'like', $like));
        }

        $accounts = $query->orderBy('users.name')->orderBy('users.id')
            ->paginate($this->perPage($request, self::PER_PAGE))
            ->withQueryString();

        $pending = AccountInvitation::query()
            ->whereIn('user_id', $accounts->getCollection()->pluck('id'))
            ->whereNull('redeemed_at')
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->pluck('user_id')
            ->all();

        $reader = app(AccessReader::class);
        $actorRoles = $reader->roleNames($viewer->id);
        $actorEffective = $reader->effectivePermissions($viewer->id);
        $mayWrite = $viewer->can(Permission::ADMIN_ACCOUNT_UPDATE->value)
            || $viewer->can(Permission::ADMIN_ACCOUNT_GRANTS_MANAGE->value);

        return Inertia::render('admin/accounts/Index', [
            'accounts' => $accounts->through(function (User $account) use ($pending, $viewer, $reader, $actorRoles, $actorEffective, $mayWrite): array {
                $roles = $reader->roleNames($account->id);
                $effective = $reader->effectivePermissions($account->id);

                return [
                    'uuid' => $account->uuid,
                    'name' => $account->name,
                    'email' => $account->email,
                    'role' => ($account->staffRole() ?? RoleName::Admin)->value,
                    'email_verified' => $account->email_verified_at !== null,
                    'invitation_pending' => in_array($account->id, $pending, true),
                    'permissions_count' => count(array_filter(
                        $effective,
                        fn (string $name): bool => Permission::tryFrom($name)?->group() === PermissionGroup::Business,
                    )),
                    'created_at' => $account->created_at,
                    'can_edit' => $mayWrite && AccountAuthority::canManage($actorRoles, $actorEffective, $roles, $effective, $account->id, $viewer->id),
                ];
            }),
            'filters' => [
                'search' => $search,
                'role' => $requestedRole !== null && in_array($requestedRole, $visibleRoles, true) ? $requestedRole->value : '',
            ],
            'roleOptions' => array_map(fn (RoleName $r): string => $r->value, $visibleRoles),
        ]);
    }

    public function create(Request $request, PermissionCatalogView $catalog): Response
    {
        $viewer = $this->viewer($request);
        Gate::forUser($viewer)->authorize('create', User::class);

        return Inertia::render('admin/accounts/Create', $catalog->build($viewer, null));
    }

    public function store(StoreAdminAccountRequest $request, AdminAccountService $service): RedirectResponse
    {
        $account = $service->create($this->viewer($request), $request->profile(), $request->delta());

        Inertia::flash('toast', ['type' => 'success', 'message' => __('toast.accounts.created')]);

        return redirect()->route('admin.accounts.edit', $account, 303);
    }

    public function edit(Request $request, User $user, PermissionCatalogView $catalog): Response
    {
        $viewer = $this->viewer($request);
        $gate = Gate::forUser($viewer);
        $gate->authorize('view', $user);

        $can = [
            'update' => $gate->allows('update', $user),
            'manage_grants' => $gate->allows('manageGrants', $user),
            'view_grants' => $gate->allows('viewGrants', $user),
            'resend_invitation' => $gate->allows('resendInvitation', $user),
            'view_audit' => $gate->allows('viewAudit', $user),
        ];

        $view = $can['view_grants']
            ? $catalog->build($viewer, $user, manageable: $can['manage_grants'])
            : ['catalog' => null, 'selectAll' => []];

        $invitation = AccountInvitation::query()
            ->where('user_id', $user->id)
            ->whereNull('redeemed_at')
            ->whereNull('revoked_at')
            ->where('expires_at', '>', now())
            ->latest('id')
            ->first();

        return Inertia::render('admin/accounts/Edit', [
            'account' => [
                'uuid' => $user->uuid,
                'name' => $user->name,
                'first_name' => $user->first_name ?? '',
                'last_name' => $user->last_name ?? '',
                'first_name_ar' => $user->first_name_ar,
                'last_name_ar' => $user->last_name_ar,
                'email' => $user->email,
                'phone' => $user->phone,
                'role' => ($user->staffRole() ?? RoleName::Admin)->value,
                'email_verified' => $user->email_verified_at !== null,
                'invitation' => [
                    'pending' => $invitation !== null,
                    'expires_at' => $invitation?->expires_at->toIso8601String(),
                ],
            ],
            'can' => $can,
            'catalog' => $view['catalog'],
            'selectAll' => $view['selectAll'],
            'history' => $can['view_audit'] ? $this->history($viewer, $user) : null,
        ]);
    }

    public function update(UpdateAdminAccountRequest $request, User $user, AdminAccountService $service): RedirectResponse
    {
        $service->updateProfile($this->viewer($request), $user, $request->profile());

        Inertia::flash('toast', ['type' => 'success', 'message' => __('toast.accounts.updated')]);

        return back();
    }

    private function viewer(Request $request): User
    {
        $viewer = $request->user();
        abort_unless($viewer instanceof User, 403);

        return $viewer;
    }

    /**
     * Newest first. Actors go through ActorLabel: a developer behind an entry
     * is masked for anyone who may not see developers.
     *
     * @return list<array<string, mixed>>
     */
    private function history(User $viewer, User $account): array
    {
        $entries = [];

        $logs = AccountAuditLog::query()
            ->where('target_id', $account->id)
            ->with('actor')
            ->orderByDesc('id')
            ->limit(self::HISTORY_LIMIT)
            ->get();

        foreach ($logs as $log) {
            $entries[] = [
                'uuid' => $log->uuid,
                'action' => $log->action->key(),
                'actor' => ActorLabel::for($viewer, $log->actor),
                'changes' => array_intersect_key($log->changeSet(), ['granted' => 1, 'revoked' => 1, 'fields' => 1]),
                'created_at' => $log->created_at,
            ];
        }

        return $entries;
    }
}
