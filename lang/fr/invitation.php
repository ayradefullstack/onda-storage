<?php

declare(strict_types=1);

// Invitation d'un compte du personnel : l'e-mail (AccountInvitationNotification)
// et le message affiché une fois le mot de passe défini. Elle ne nomme jamais
// la personne qui l'a envoyée.

return [
    'mail' => [
        'subject' => 'Invitation au portail ONDA',
        'title' => 'Votre compte du personnel ONDA',
        'greeting' => 'Bonjour :name,',
        'intro' => "Un compte a été préparé pour vous sur le portail numérique officiel de l'ONDA. Définissez votre mot de passe pour l'activer.",
        'expires' => 'Ce lien est valable :minutes minutes.',
        'action' => 'Définir mon mot de passe',
        'subcopy' => "Si vous éprouvez des difficultés en cliquant sur le bouton « :action », copiez et collez l'URL suivante dans votre navigateur web :",
        'warning_title' => 'Avis de sécurité',
        'warning_text' => "Si vous n'attendiez pas cette invitation, ignorez cet email. Ne communiquez jamais ce lien.",
        'outro_support' => 'Pour toute assistance, contactez le support technique ONDA à contact@onda.dz.',
        'outro_regards' => 'Cordialement,',
        'outro_signature' => "Direction des Systèmes d'Information — ONDA Algérie",
    ],

    // Affiché sur la page de connexion une fois le mot de passe défini.
    'accepted' => 'Votre mot de passe a été défini. Vous pouvez maintenant vous connecter.',
];
