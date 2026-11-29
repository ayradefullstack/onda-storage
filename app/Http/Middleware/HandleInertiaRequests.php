<?php

namespace App\Http\Middleware;

use App\Domain\Localization\LanguageService;
use App\Services\Access\StaffContext;
use App\Services\Appearance\DashboardBackgroundService;
use App\Services\Navigation\StaffNavCounts;
use App\Services\Storage\StorageMeterService;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $isStaff = $user?->isStaff() === true;
        // kind/roles/can: permission keys only, never portal.* nor, for
        // non-developers, technical.* (see StaffContext).
        $auth = fn (): array => ['user' => $user, ...StaffContext::share($user)];

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            // For staff both travel with EVERY response, partial reloads
            // included: the sidebar never keeps a revoked link or an old
            // count. Non-staff pages carry no `navCounts` key at all.
            'auth' => $isStaff ? Inertia::always($auth) : $auth(),
            ...($isStaff ? [
                'navCounts' => Inertia::always(fn (): array => app(StaffNavCounts::class)->for($request)),
            ] : []),
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
            'locale' => app()->getLocale(),
            'direction' => app(LanguageService::class)->direction(app()->getLocale()),
            'defaultLocale' => app(LanguageService::class)->defaultCode(),
            // Selectable languages — the switcher and every client-side
            // locale check read this, never a hardcoded list.
            'languages' => app(LanguageService::class)->active()->values()->all(),
            // Client upload scheduler limits (config/vault.php), tunable
            // per host without a rebuild.
            'upload' => [
                'maxInFlight' => max(1, (int) config('vault.upload.client_max_in_flight')),
                'perFileInFlight' => max(1, (int) config('vault.upload.client_per_file_in_flight')),
            ],
            // The signed-in user's own background (null for guests). Lazy, so
            // it reflects what this request changed.
            'dashboardBackground' => fn (): ?array => app(DashboardBackgroundService::class)->shared($request->user()),
            // The sidebar storage card: the author's own quota, or the
            // ONDA-wide aggregate for staff. Saved values only.
            'storageMeter' => fn (): ?array => app(StorageMeterService::class)->for($request->user()),
        ];
    }
}
