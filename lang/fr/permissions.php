<?php

declare(strict_types=1);

// Libellés du contrôle d'accès : qui a agi, et pourquoi une modification de droits est refusée.
// Les libellés des droits eux-mêmes sont dans resources/js/locales/*.json (permissions.keys.*).

return [
    // Affiché à la place de l'identité d'un développeur pour le personnel qui n'a pas le droit de la voir.
    'masked_actor' => 'Équipe ONDA',

    'empty' => [
        'title' => 'Aucun droit attribué pour le moment',
        'body' => "Votre compte est actif mais ne dispose d'aucun droit. Contactez un super-administrateur pour obtenir un accès.",
    ],

    'errors' => [
        // UN SEUL texte pour tous les refus (inconnu, réservé, rang, ensemble identique, non détenu) :
        // il ne doit pas révéler quelle règle a été appliquée.
        'grant_rejected' => 'Cette modification des droits ne peut pas être appliquée.',
        // :permission est la clé du droit manquant.
        'requires_missing' => 'Cette sélection nécessite aussi le droit « :permission ».',
    ],
];
