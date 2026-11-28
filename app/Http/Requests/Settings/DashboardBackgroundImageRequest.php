<?php

declare(strict_types=1);

namespace App\Http\Requests\Settings;

use App\Services\Appearance\DashboardBackgroundService;
use App\Services\Appearance\WallpaperImageException;
use App\Services\Appearance\WallpaperImageProcessor;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\Validator;

class DashboardBackgroundImageRequest extends FormRequest
{
    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'image' => [
                'bail',
                'required',
                'file',
                'max:'.intdiv(DashboardBackgroundService::MAX_BYTES, 1024),
                'mimes:jpg,jpeg,png,webp',
                'mimetypes:'.implode(',', DashboardBackgroundService::TYPES),
                sprintf(
                    'dimensions:min_width=%d,min_height=%d,max_width=%d,max_height=%d',
                    DashboardBackgroundService::MIN_WIDTH,
                    DashboardBackgroundService::MIN_HEIGHT,
                    DashboardBackgroundService::MAX_WIDTH,
                    DashboardBackgroundService::MAX_HEIGHT,
                ),
            ],
        ];
    }

    /**
     * The checks the rules cannot express: the real image type, the pixel
     * count and the memory needed to decode it.
     *
     * @return list<Closure(Validator): void>
     */
    public function after(WallpaperImageProcessor $processor): array
    {
        return [
            function (Validator $validator) use ($processor): void {
                $image = $this->file('image');

                if ($validator->errors()->isNotEmpty() || ! $image instanceof UploadedFile) {
                    return;
                }

                try {
                    $processor->inspect((string) $image->getRealPath());
                } catch (WallpaperImageException $e) {
                    $validator->errors()->add('image', __($e->translationKey()));
                }
            },
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        $dimensions = __('appearance.dimensions', [
            'min_width' => DashboardBackgroundService::MIN_WIDTH,
            'min_height' => DashboardBackgroundService::MIN_HEIGHT,
            'max_width' => DashboardBackgroundService::MAX_WIDTH,
            'max_height' => DashboardBackgroundService::MAX_HEIGHT,
        ]);

        return [
            'image.required' => __('appearance.required'),
            'image.file' => __('appearance.required'),
            // PHP itself refused the file (larger than upload_max_filesize,
            // or cut off on the way).
            'image.uploaded' => __('appearance.upload_failed'),
            'image.max' => __('appearance.size', [
                'max' => intdiv(DashboardBackgroundService::MAX_BYTES, 1024 * 1024),
            ]),
            'image.mimes' => __('appearance.type'),
            'image.mimetypes' => __('appearance.type'),
            'image.dimensions' => $dimensions,
        ];
    }
}
