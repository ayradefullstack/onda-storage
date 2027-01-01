<?php

use App\Http\Controllers\Settings\DashboardBackgroundController;
use App\Http\Controllers\Settings\ProfileController;
use App\Http\Controllers\Settings\SecurityController;
use App\Http\Controllers\Settings\SessionController;
use App\Http\Controllers\Settings\StorageCapacityController;
use App\Http\Middleware\HandleInertiaRequests;
use App\Models\PlatformStorage;
use Illuminate\Auth\Middleware\RequirePassword;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth'])->group(function () {
    Route::redirect('settings', '/settings/profile');

    Route::get('settings/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('settings/profile', [ProfileController::class, 'update'])
        ->middleware('throttle:10,1,profile-update')
        ->name('profile.update');

    // Reads the user's own background again (another tab changed it): JSON,
    // never a page, so no controller of the current page runs again. Not
    // `verified`: unverified accounts already receive this as a shared prop.
    Route::get('settings/appearance/background', [DashboardBackgroundController::class, 'state'])
        ->middleware('throttle:60,1,wallpaper-state')
        ->withoutMiddleware(HandleInertiaRequests::class)
        ->name('appearance.background.state');
});

Route::middleware(['auth', 'verified'])->group(function () {
    Route::delete('settings/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    Route::get('settings/security', [SecurityController::class, 'edit'])
        ->middleware(RequirePassword::class)
        ->name('security.edit');

    Route::put('settings/password', [SecurityController::class, 'update'])
        ->middleware('throttle:6,1')
        ->name('user-password.update');

    // Open sessions and login history of the session user.
    Route::middleware(RequirePassword::class)->group(function () {
        Route::get('settings/sessions', [SessionController::class, 'index'])->name('sessions.index');
        Route::delete('settings/sessions', [SessionController::class, 'destroyOthers'])->name('sessions.destroy-others');
        Route::delete('settings/sessions/{session}', [SessionController::class, 'destroy'])
            ->where('session', '[0-9a-f]{64}')
            ->name('sessions.destroy');
    });

    Route::inertia('settings/appearance', 'settings/Appearance')->name('appearance.edit');

    // The user's own dashboard background (no route parameter: the owner is
    // the session user). Each throttle has its own prefix, because unprefixed
    // throttles share one counter per user.
    Route::put('settings/appearance/background', [DashboardBackgroundController::class, 'update'])
        ->middleware('throttle:30,1,wallpaper-mode')
        ->name('appearance.background.update');
    Route::post('settings/appearance/background/image', [DashboardBackgroundController::class, 'store'])
        ->middleware('throttle:10,1,wallpaper-upload')
        ->name('appearance.background.store');
    Route::delete('settings/appearance/background/image', [DashboardBackgroundController::class, 'destroy'])
        ->middleware('throttle:20,1,wallpaper-delete')
        ->name('appearance.background.destroy');
    // Serves image bytes, never a page: without the Inertia middleware, which
    // would overwrite the `Vary: Cookie` header.
    Route::get('settings/appearance/background/image', [DashboardBackgroundController::class, 'show'])
        ->middleware('throttle:120,1,wallpaper-image')
        ->withoutMiddleware(HandleInertiaRequests::class)
        ->name('appearance.background.show');
});

// The storage capacity allocated to ONDA: staff settings, super_admin and
// developer only (PlatformStoragePolicy, re-checked by the FormRequest).
Route::middleware(['auth', 'verified', 'staff', 'can:updateCapacity,'.PlatformStorage::class])->group(function () {
    Route::get('settings/storage', [StorageCapacityController::class, 'edit'])->name('storage-capacity.edit');
    Route::put('settings/storage', [StorageCapacityController::class, 'update'])
        ->middleware('throttle:10,1,storage-capacity')
        ->name('storage-capacity.update');
});

Route::get('.well-known/passkey-endpoints', function () {
    return response()->json([
        'enroll' => route('security.edit'),
        'manage' => route('security.edit'),
    ]);
})->name('well-known.passkeys');
