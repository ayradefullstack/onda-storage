<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\ThrottleRequests;
use Symfony\Component\HttpFoundation\Response;

/**
 * Per-IP limits for the Fortify forms the package leaves unthrottled
 * (registration, forgotten password, password reset). Fortify has no
 * per-route option for these, so this sits in `fortify.middleware` and acts
 * on those route names only. Limits: FortifyServiceProvider.
 */
final class ThrottleGuestForms
{
    private const LIMITERS = [
        'register.store' => 'register',
        'password.email' => 'password-email',
        'password.update' => 'password-reset',
    ];

    public function __construct(private readonly ThrottleRequests $throttle) {}

    public function handle(Request $request, Closure $next): Response
    {
        $limiter = self::LIMITERS[$request->route()?->getName()] ?? null;

        return $limiter === null ? $next($request) : $this->throttle->handle($request, $next, $limiter);
    }
}
