<?php

use App\Http\Controllers\Admin\Account\AdminAccountController;
use App\Http\Controllers\Admin\Account\AdminAccountInvitationController;
use App\Http\Controllers\Admin\Account\AdminAccountPermissionController;
use App\Http\Controllers\Admin\AuthorController;
use App\Http\Controllers\Admin\ConsultationAssetController;
use App\Http\Controllers\Admin\ConsultOriginalController;
use App\Http\Controllers\Admin\DashboardController;
use App\Http\Controllers\Admin\LanguageController;
use App\Http\Controllers\Admin\MediaFileReviewController;
use App\Http\Controllers\Admin\MediaVariantController;
use App\Http\Controllers\Admin\OeuvreController;
use App\Http\Controllers\Admin\OeuvreFileReviewController;
use App\Http\Controllers\Admin\OeuvreReviewController;
use App\Http\Controllers\Admin\Referentiel\CollegeController;
use App\Http\Controllers\Admin\Referentiel\DocumentController;
use App\Http\Controllers\Admin\Referentiel\GestionController;
use App\Http\Controllers\Admin\Referentiel\MemberController;
use App\Http\Controllers\Admin\Referentiel\TypeController;
use App\Http\Middleware\EnsureConsultationAccess;
use Illuminate\Support\Facades\Route;

/**
 * Admin authenticates through the same `web` guard and the same Fortify
 * `/login` as everyone else (see config/auth.php and LoginResponse) — this
 * file only adds the `staff` boundary (admin, super_admin, developer) on top;
 * every route below then states the permission it needs.
 */
Route::middleware(['auth', 'verified', 'staff'])->prefix('admin')->name('admin.')->group(function () {
    Route::get('dashboard', DashboardController::class)->name('dashboard');

    // Languages: no destroy route — retire with `is_active`. Keyed by code.
    Route::prefix('languages')->name('languages.')->group(function () {
        Route::get('/', [LanguageController::class, 'index'])->middleware('permission:language.list')->name('index');
        Route::post('/', [LanguageController::class, 'store'])->middleware('permission:language.create')->name('store');
        // update vs deactivate is decided by UpdateLanguageRequest::authorize().
        Route::patch('/{language}', [LanguageController::class, 'update'])->name('update');
        Route::post('/{language}/default', [LanguageController::class, 'makeDefault'])->middleware('permission:language.set_default')->name('make-default');
    });

    Route::prefix('authors')->name('authors.')->group(function () {
        Route::get('/', [AuthorController::class, 'index'])->middleware('permission:authors.list')->name('index');
        Route::get('/{user:uuid}', [AuthorController::class, 'show'])->middleware('permission:authors.view')->name('show');
    });

    Route::prefix('oeuvres')->name('oeuvres.')->group(function () {
        Route::get('/', [OeuvreController::class, 'index'])->middleware('permission:oeuvre.list')->name('index');
        Route::get('/{oeuvre:uuid}', [OeuvreController::class, 'show'])->middleware('permission:oeuvre.inspect')->name('show');

        // The three decisions. Every rule about which of them is legal
        // right now lives in OeuvreStatusMachine, not in this file and not
        // in the controller.
        Route::post('/{oeuvre:uuid}/review', [OeuvreReviewController::class, 'review'])->middleware('permission:oeuvre.review.start')->name('review');
        Route::post('/{oeuvre:uuid}/approve', [OeuvreReviewController::class, 'approve'])->middleware('permission:oeuvre.register')->name('approve');
        Route::post('/{oeuvre:uuid}/reject', [OeuvreReviewController::class, 'reject'])->middleware('permission:oeuvre.reject')->name('reject');

        // What the review dialog shows, and which of the three it may
        // offer — computed from those same rules (JSON only).
        Route::get('/{oeuvre:uuid}/decision', [OeuvreReviewController::class, 'summary'])->middleware('permission:oeuvre.inspect')->name('decision');

        // File review: a deposited file shown through server-generated
        // DERIVATIVES only. The media file is resolved through the oeuvre
        // (scoped bindings), so a file of another oeuvre is a 404. The asset
        // route is signed, bound to the issuing admin, and has no path to
        // the original — see OeuvreFileReviewController's docblock.
        Route::scopeBindings()->group(function () {
            Route::get('/{oeuvre:uuid}/files/{mediaFile:uuid}/review', [OeuvreFileReviewController::class, 'show'])
                ->middleware('permission:file.review.view')
                ->name('files.review');
            // The officer's decision on ONE file (accepted / rejected / pending).
            // Holder and file-status rules live in DecideMediaFile.
            Route::post('/{oeuvre:uuid}/files/{mediaFile:uuid}/review', [MediaFileReviewController::class, 'store'])
                ->middleware('permission:file.review.view')
                ->name('files.decide')
                // A file the author removed answers 422 (DecideMediaFile),
                // not a bare 404.
                ->withTrashed();
            Route::get('/{oeuvre:uuid}/files/{mediaFile:uuid}/review/assets', [OeuvreFileReviewController::class, 'assets'])
                ->middleware('permission:file.review.view')
                ->name('files.review.assets');
            Route::get('/{oeuvre:uuid}/files/{mediaFile:uuid}/consult/{asset}', ConsultationAssetController::class)
                ->middleware(['permission:file.review.view', 'signed', EnsureConsultationAccess::class])
                ->name('files.consult.asset');
            // The decrypted ORIGINAL of a pdf / docx / video / audio file,
            // inline, for the browser to render. Same gate as the asset
            // route plus a delivery-mode check; scoped binding makes a file
            // of another oeuvre a 404. See ConsultOriginalController.
            Route::get('/{oeuvre:uuid}/files/{mediaFile:uuid}/original', ConsultOriginalController::class)
                ->middleware(['permission:file.review.view', 'signed', EnsureConsultationAccess::class])
                ->name('files.consult.original');
        });
    });

    /**
     * Reference data — the five seeded classification tables.
     *
     * A route per tab, not client-side tabs over one payload: a deep link
     * has to work, a refresh has to stay on the same tab, and each table
     * carries its own pagination, search and filters.
     *
     * There is deliberately NO destroy route on any of them. A college
     * with deposits filed under it must never disappear, and soft-deleting
     * one would leave those oeuvres pointing at a trashed parent —
     * retiring is `status` / `is_disabled`.
     */
    Route::prefix('referentiel')->name('referentiel.')->group(function () {
        Route::get('types', [TypeController::class, 'index'])->middleware('permission:referentiel.types.list')->name('types');
        Route::post('types', [TypeController::class, 'store'])->middleware('permission:referentiel.types.create')->name('types.store');
        Route::patch('types/{registerType:uuid}', [TypeController::class, 'update'])->name('types.update');

        Route::get('gestions', [GestionController::class, 'index'])->middleware('permission:referentiel.gestions.list')->name('gestions');
        Route::post('gestions', [GestionController::class, 'store'])->middleware('permission:referentiel.gestions.create')->name('gestions.store');
        Route::patch('gestions/{typeGestion:uuid}', [GestionController::class, 'update'])->name('gestions.update');

        Route::get('colleges', [CollegeController::class, 'index'])->middleware('permission:referentiel.colleges.list')->name('colleges');
        Route::post('colleges', [CollegeController::class, 'store'])->middleware('permission:referentiel.colleges.create')->name('colleges.store');
        Route::patch('colleges/{college:uuid}', [CollegeController::class, 'update'])->name('colleges.update');

        Route::get('membres', [MemberController::class, 'index'])->middleware('permission:referentiel.members.list')->name('membres');
        Route::post('membres', [MemberController::class, 'store'])->middleware('permission:referentiel.members.create')->name('membres.store');
        Route::patch('membres/{registerTypeMember:uuid}', [MemberController::class, 'update'])->name('membres.update');

        Route::get('documents', [DocumentController::class, 'index'])->middleware('permission:referentiel.documents.list')->name('documents');
        Route::post('documents', [DocumentController::class, 'store'])->middleware('permission:referentiel.documents.create')->name('documents.store');
        Route::patch('documents/{document:uuid}', [DocumentController::class, 'update'])->name('documents.update');
        // Asked from the edit dialog before `is_required` is turned on, so
        // the officer sees how many drafts it would block.
        Route::get('documents/{document:uuid}/impact', [DocumentController::class, 'impact'])
            ->middleware('permission:referentiel.documents.update')
            ->name('documents.impact');
    });

    // Staff accounts. Names and middleware are fixed by the backend contract;
    // update / permissions.update / invitation.store are authorized inside the
    // controllers through AdminAccountPolicy.
    Route::prefix('accounts')->name('accounts.')->group(function () {
        Route::get('/', [AdminAccountController::class, 'index'])->middleware('permission:admin_account.list')->name('index');
        Route::get('/create', [AdminAccountController::class, 'create'])->middleware(['permission:admin_account.create', 'password.confirm'])->name('create');
        Route::post('/', [AdminAccountController::class, 'store'])->middleware(['permission:admin_account.create', 'password.confirm'])->name('store');
        Route::get('/{user:uuid}', [AdminAccountController::class, 'edit'])->middleware(['permission:admin_account.view', 'password.confirm'])->name('edit');
        Route::patch('/{user:uuid}', [AdminAccountController::class, 'update'])->middleware('password.confirm')->name('update');
        Route::patch('/{user:uuid}/permissions', [AdminAccountPermissionController::class, 'update'])->middleware('password.confirm')->name('permissions.update');
        Route::post('/{user:uuid}/invitation', [AdminAccountInvitationController::class, 'store'])->middleware('password.confirm')->name('invitation.store');
    });

    // The review console's cheap preview path — see MediaVariantController's
    // docblock. Never exposes the vault-scale original; that's the existing
    // media.link/media.stream pair (routes/web.php), reused as-is with the
    // role gate widened to admit admin.
    Route::get('/media/{mediaFile:uuid}/variant/{kind}', [MediaVariantController::class, 'show'])
        ->where('kind', 'poster|preview|waveform')
        ->middleware('permission:oeuvre.inspect')
        ->name('media.variant');
});
