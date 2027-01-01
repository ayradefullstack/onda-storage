<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Services\Auth\LoginSessionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Asked every few seconds by an open page, so a browser signed out from
 * another device leaves by itself (resources/js/lib/sessionWatch.ts).
 *
 * The route runs cookie decryption only, WITHOUT the session middleware:
 * polling must not keep an idle session alive, and the guard must not run,
 * or a "remember me" cookie would sign the browser in again. It tells the
 * caller one thing, about the session cookie it already holds.
 */
final class SessionAliveController extends Controller
{
    public function __invoke(Request $request, LoginSessionService $sessions): JsonResponse
    {
        $id = $request->cookie((string) config('session.cookie'));

        return response()->json(['alive' => $sessions->isAlive(is_string($id) ? $id : null)])
            ->header('Cache-Control', 'no-store, private');
    }
}
