<?php

use App\Http\Controllers\SessionAliveController;
use App\Http\Middleware\EnsureStaff;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SetLocale;
use App\Http\Responses\LoginResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Middleware\AddLinkHeadersForPreloadedAssets;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Spatie\Permission\Middleware\PermissionMiddleware;
use Spatie\Permission\Middleware\RoleMiddleware;
use Spatie\Permission\Middleware\RoleOrPermissionMiddleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        // Polled by every signed-in page (resources/js/lib/sessionWatch.ts).
        // Outside the `web` stack on purpose, cookie decryption only: see
        // SessionAliveController. No throttle: one primary-key lookup, and
        // only for a cookie this app encrypted.
        then: fn () => Route::get('session/alive', SessionAliveController::class)
            ->middleware(EncryptCookies::class)
            ->name('session.alive'),
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['appearance', 'sidebar_state', 'locale']);

        $middleware->web(append: [
            HandleAppearance::class,
            SetLocale::class,
            HandleInertiaRequests::class,
            AddLinkHeadersForPreloadedAssets::class,
        ]);

        $middleware->alias([
            'staff' => EnsureStaff::class,
            'role' => RoleMiddleware::class,
            'permission' => PermissionMiddleware::class,
            'role_or_permission' => RoleOrPermissionMiddleware::class,
        ]);

        // Both admin and author authenticate on the single `web` guard now
        // (see config/auth.php) — there is no second guard to branch on, so
        // Laravel's own default for a rejected guest (redirect to
        // `route('login')`, when a route named `login` exists) is correct
        // as-is and needs no override here.

        // An already-authenticated user hitting a guest-only route (e.g.
        // revisiting /login from a bookmark or a stale tab) is sent to
        // wherever their role belongs — the exact same decision `LoginResponse`
        // makes right after authenticating, reused here so the two can't drift.
        $middleware->redirectUsersTo(
            fn (Request $request) => LoginResponse::redirectPath($request),
        );
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
