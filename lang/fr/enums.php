<?php

declare(strict_types=1);

// Labels of the App\Enums\** cases: enums.<model>.<attribute>.<key>.
// Kept in step with resources/js/locales/fr.json where the UI shows the same status.

return [
    'oeuvre' => [
        'status' => [
            'draft' => 'Brouillon',
            'submitted' => 'En attente',
            'under_review' => 'En examen',
            'registered' => 'Enregistrée',
            'rejected' => 'Rejetée',
        ],
    ],
    'media_file' => [
        'status' => [
            'uploading' => 'Téléversement',
            'assembling' => 'Finalisation',
            'scanning' => 'Vérification',
            'processing' => 'Préparation',
            'ready' => 'Déposé',
            'failed' => 'Échec',
            'quarantined' => "En attente d'examen",
        ],
        'review_status' => [
            'pending' => 'À examiner',
            'accepted' => 'Accepté',
            'rejected' => 'Rejeté',
        ],
    ],
    'upload_session' => [
        'status' => [
            'pending' => 'En attente',
            'uploading' => 'Téléversement',
            'aborted' => 'Annulé',
            'completed' => 'Téléversé',
        ],
    ],
    'media_variant' => [
        'kind' => [
            'poster' => 'Affiche',
            'preview' => 'Extrait',
            'waveform' => "Forme d'onde",
            'thumbnail' => 'Vignette',
        ],
    ],
    'file_access_log' => [
        'action' => [
            'stream' => 'Lecture',
            'download' => 'Téléchargement',
            'preview' => 'Aperçu',
            'delete' => 'Suppression',
            'purge' => 'Purge',
            'deposit' => 'Dépôt',
            'inspect' => 'Inspection',
            'admin_consult' => 'Consultation (agent)',
            'bytes_released' => 'Octets libérés',
            'bytes_kept' => 'Octets conservés',
            'bytes_missing' => 'Octets manquants',
            'consult_original' => "Consultation de l'original",
        ],
    ],
    'media_consultation' => [
        'status' => [
            'pending' => 'Préparation',
            'ready' => 'Prêt',
            'failed' => 'Échec',
            'unsupported' => 'Indisponible',
        ],
    ],
    'language' => [
        'direction' => [
            'ltr' => 'De gauche à droite',
            'rtl' => 'De droite à gauche',
        ],
    ],
    'type_gestion' => [
        'type_gestion' => [
            'collective' => 'Gestion collective',
            'individual' => 'Gestion individuelle',
            'simple' => 'Protection simple',
        ],
    ],
    'referentiel' => [
        'status' => [
            'active' => 'Actif',
            'inactive' => 'Inactif',
        ],
    ],
    'account_audit_log' => [
        'action' => [
            'account_created' => 'Compte créé',
            'profile_updated' => 'Profil modifié',
            'permissions_changed' => 'Droits modifiés',
            'invitation_sent' => 'Invitation envoyée',
            'invitation_redeemed' => 'Invitation acceptée',
            'staff_provisioned' => 'Compte initialisé',
        ],
    ],
    'login_activity' => [
        'method' => [
            'password' => 'Mot de passe',
            'two_factor' => 'Double authentification',
            'recovery_code' => 'Code de récupération',
            'passkey' => 'Clé d\'accès',
            'registration' => 'Création du compte',
            'remembered' => 'Se souvenir de moi',
        ],
        'end_reason' => [
            'logout' => 'Déconnexion',
            'revoked' => 'Fermée depuis un autre appareil',
            'password_changed' => 'Mot de passe modifié',
            'password_reset' => 'Mot de passe réinitialisé',
        ],
    ],
    'user' => [
        'dashboard_background_mode' => [
            'onda3d' => 'Scène 3D',
            'gradient' => 'Dégradé',
            'plain' => 'Uni',
            'photo' => 'Photo',
        ],
    ],
];
