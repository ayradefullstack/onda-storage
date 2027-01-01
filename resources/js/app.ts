import { createInertiaApp, router } from '@inertiajs/vue3';
import { initializeTheme } from '@/composables/useAppearance';
import { initializeGlobalLoader } from '@/composables/useGlobalLoader';
import { applyLocale, createAppI18n, findLanguage } from '@/i18n';
import AppLayout from '@/layouts/AppLayout.vue';
import AuthLayout from '@/layouts/AuthLayout.vue';
import PublicLayout from '@/layouts/PublicLayout.vue';
import SettingsLayout from '@/layouts/settings/Layout.vue';
import { initializeFlashToast } from '@/lib/flashToast';
import { initializeSessionWatch } from '@/lib/sessionWatch';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name === 'Home':
                return PublicLayout;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            default:
                return AppLayout;
        }
    },
    progress: {
        color: '#1C9976',
        // The thin bar covers short visits; the AppLoader overlay takes
        // over after 300 ms (see useGlobalLoader), so no spinner here.
        delay: 100,
        showSpinner: false,
    },
    withApp(app, { page }) {
        // `locale` and `languages` are shared by the backend and already
        // validated against the `languages` table by SetLocale.
        const i18n = createAppI18n(page.props.locale, page.props.languages);
        app.use(i18n);

        // Inertia visits (e.g. the language switcher) never re-run
        // app.blade.php, so nothing would otherwise update vue-i18n's active
        // locale or <html dir/lang> after the first load — this keeps both
        // in sync with every navigation, with no page reload.
        router.on('navigate', (event) => {
            const { locale, languages } = event.detail.page.props;
            const language = findLanguage(languages, locale);

            if (language) {
                applyLocale(i18n, language);
            }
        });
    },
});

// This will set light / dark mode on page load...
initializeTheme();

// Listen for global Inertia requests and show ONDA loading screen...
initializeGlobalLoader();

// This will listen for flash toast data from the server...
initializeFlashToast();

// Leave the page when this session is ended from another device...
initializeSessionWatch();
