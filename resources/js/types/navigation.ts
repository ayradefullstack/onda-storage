import type { InertiaLinkProps } from '@inertiajs/vue3';
import type { LucideIcon } from '@lucide/vue';

export type BreadcrumbItem = {
    /** An i18n key, unless `literal`. */
    title: string;
    /** Absent: plain text (a group, the current page, or no access). */
    href?: NonNullable<InertiaLinkProps['href']>;
    /** The title is a record's own name: never translated. */
    literal?: boolean;
};

export type NavItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
    icon?: LucideIcon;
    isActive?: boolean;
};
