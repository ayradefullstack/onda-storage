<?php

declare(strict_types=1);

// Staff account invitation: the e-mail (AccountInvitationNotification) and the
// flash after the password is set. It never names the person who sent it.

return [
    'mail' => [
        'subject' => 'You have been invited to the ONDA portal',
        'title' => 'Your ONDA staff account',
        'greeting' => 'Hello :name,',
        'intro' => 'An account has been prepared for you on the official ONDA digital portal. Set your password to activate it.',
        'expires' => 'This link is valid for :minutes minutes.',
        'action' => 'Set my password',
        'subcopy' => 'If you have trouble clicking the ":action" button, copy and paste the URL below into your web browser:',
        'warning_title' => 'Security notice',
        'warning_text' => 'If you were not expecting this invitation, ignore this email. Never share this link.',
        'outro_support' => 'For any assistance, contact ONDA technical support at contact@onda.dz.',
        'outro_regards' => 'Best regards,',
        'outro_signature' => 'Information Systems Department — ONDA Algeria',
    ],

    // Flashed on the sign-in page after the password has been set.
    'accepted' => 'Your password has been set. You can now sign in.',
];
