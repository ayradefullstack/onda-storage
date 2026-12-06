<?php

/*
 * Local demo accounts (RoleAndUserSeeder). The secret is read from the process
 * environment only: it is never committed and never written to .env.
 */
return [
    'password' => env('ONDA_DEMO_PASSWORD', null) ?: env('ONDA_PROVISION_PASSWORD', null),
];
