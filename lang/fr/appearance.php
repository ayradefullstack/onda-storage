<?php

declare(strict_types=1);

// Validation and processing messages of the dashboard background upload.

return [
    'required' => 'Choisissez une photo à téléverser.',
    'upload_failed' => 'La photo n’a pas pu être téléversée. Vérifiez sa taille et réessayez.',
    'size' => 'La photo ne doit pas dépasser :max Mo.',
    'type' => 'La photo doit être au format JPEG, PNG ou WebP.',
    'dimensions' => 'La photo doit mesurer entre :min_width × :min_height et :max_width × :max_height pixels.',
    'pixels' => 'La photo contient trop de pixels (16 mégapixels au maximum). Choisissez une version plus petite.',
    'memory' => 'La photo est trop grande pour être traitée par le serveur. Choisissez une version plus petite.',
    'decode' => 'La photo est illisible. Elle est peut-être endommagée ou animée.',
    'storage' => 'La photo n’a pas pu être enregistrée. Veuillez réessayer.',
    'photo_missing' => 'Téléversez une photo avant de choisir le fond photo.',
    'mode' => 'Choisissez l’un des fonds disponibles.',
];
