<?php

declare(strict_types=1);

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\StorageCapacityRequest;
use App\Services\Storage\PlatformStorageService;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;
use Inertia\Response;

/**
 * The storage capacity allocated to ONDA (super_admin and developer, see
 * PlatformStoragePolicy). Changing it measures nothing: the meter recomputes
 * from the last saved measurement.
 */
class StorageCapacityController extends Controller
{
    public function edit(PlatformStorageService $storage): Response
    {
        return Inertia::render('settings/Storage', [
            'capacityBytes' => $storage->current()?->capacity_bytes,
        ]);
    }

    public function update(StorageCapacityRequest $request, PlatformStorageService $storage): RedirectResponse
    {
        $storage->setCapacity($request->capacityBytes());

        Inertia::flash('toast', ['type' => 'success', 'message' => __('toast.storage_capacity_updated')]);

        return to_route('storage-capacity.edit');
    }
}
