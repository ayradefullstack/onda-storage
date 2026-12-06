<?php

declare(strict_types=1);

// Validation and processing messages of the dashboard background upload.

return [
    'required' => 'اختر صورة لرفعها.',
    'upload_failed' => 'تعذّر رفع الصورة. تحقق من حجمها ثم أعد المحاولة.',
    'size' => 'يجب ألا يتجاوز حجم الصورة :max ميغابايت.',
    'type' => 'يجب أن تكون الصورة بصيغة JPEG أو PNG أو WebP.',
    'dimensions' => 'يجب أن تكون أبعاد الصورة بين ⁦:min_width × :min_height⁩ و⁦:max_width × :max_height⁩ بكسل.',
    'pixels' => 'تحتوي الصورة على عدد كبير جدًا من البكسلات (16 ميغابكسل كحد أقصى). اختر نسخة أصغر.',
    'memory' => 'الصورة أكبر من أن يعالجها الخادم. اختر نسخة أصغر.',
    'decode' => 'تعذّرت قراءة الصورة. قد تكون تالفة أو متحركة.',
    'storage' => 'تعذّر حفظ الصورة. يرجى إعادة المحاولة.',
    'photo_missing' => 'ارفع صورة قبل اختيار خلفية الصورة.',
    'mode' => 'اختر إحدى الخلفيات المتاحة.',
];
