/**
 * The sidebar storage card's figures (StorageMeterService).
 * `platform`: the ONDA-wide aggregate, for staff, from the last saved
 * measurement. `account`: the signed-in author's own quota.
 */
export type StorageMeter = {
    scope: 'platform' | 'account';
    /** Null: unknown (never measured). Never shown as zero. */
    used_bytes: number | null;
    /** Null: no capacity or limit set. */
    capacity_bytes: number | null;
    measured_at: string | null;
    /** May change the capacity (super_admin, developer); server-enforced. */
    can_manage: boolean;
};
