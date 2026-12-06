import type { Component } from 'vue';

export type Density = 'comfortable' | 'compact';

/**
 * One data column of one table. Selection, row index and actions are
 * structural and are never declared here. Pass only the columns the actor is
 * permitted to see: the chooser lists exactly this array.
 */
export interface GlassColumn<Row> {
    /** Stable: it is what the saved preference stores. */
    key: string;
    /** Already translated; build the array in a `computed`. */
    label: string;
    /** The identity column: always visible, the card title on mobile. */
    primary?: boolean;
    hideable?: boolean;
    defaultVisible?: boolean;
    numeric?: boolean;
    nowrap?: boolean;
    /** The server sort key. Without it the header is not a button. */
    sortKey?: string;
    /** The cell as plain text, for the CSV export. */
    value: (row: Row) => string | number;
    skeleton?: 'identity' | 'text' | 'bar' | 'switch';
}

export interface SortState {
    key: string;
    direction: 'asc' | 'desc';
}

export type ActionTone =
    'default' | 'primary' | 'success' | 'warning' | 'danger';

export interface RowAction {
    id: string;
    label: string;
    icon: Component;
    tone?: ActionTone;
    /** A navigation: rendered as a link. */
    href?: string | { url: string; method: 'get' };
    /** Overrides "label — row name". */
    ariaLabel?: string;
    /** Set when a business rule blocks the action: shown, never run. */
    disabledReason?: string;
    testid?: string;
    opensDialog?: boolean;
}

export interface FilterChip {
    key: string;
    label: string;
    value: string;
}

/** What a Laravel length-aware paginator serialises to. */
export interface TablePage {
    from: number | null;
    to: number | null;
    total: number;
    current_page?: number;
    last_page?: number;
    per_page?: number;
    links: { url: string | null; label: string; active: boolean }[];
}
