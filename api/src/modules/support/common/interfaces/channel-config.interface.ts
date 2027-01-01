export interface OrganizationHoursSource {
    business_hours: unknown;
    working_days: unknown;
    default_timezone: string | null;
}

export interface OfficeHoursStatus {
    enabled: boolean;
    open: boolean;
    /** Next opening (ISO) when closed; null when unknown or open. */
    next_open_at: string | null;
    timezone: string | null;
}
