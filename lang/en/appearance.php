<?php

declare(strict_types=1);

// Validation and processing messages of the dashboard background upload.

return [
    'required' => 'Choose a photo to upload.',
    'upload_failed' => 'The photo could not be uploaded. Check its size and try again.',
    'size' => 'The photo must not be larger than :max MB.',
    'type' => 'The photo must be a JPEG, PNG or WebP image.',
    'dimensions' => 'The photo must be between :min_width × :min_height and :max_width × :max_height pixels.',
    'pixels' => 'The photo has too many pixels (16 megapixels at most). Choose a smaller version.',
    'memory' => 'The photo is too large for the server to process. Choose a smaller version.',
    'decode' => 'The photo could not be read. It may be damaged or animated.',
    'storage' => 'The photo could not be saved. Please try again.',
    'photo_missing' => 'Upload a photo before choosing the photo background.',
    'mode' => 'Choose one of the available backgrounds.',
];
