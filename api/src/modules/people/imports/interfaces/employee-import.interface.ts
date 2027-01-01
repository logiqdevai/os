export interface Lookups {
    teams: Map<string, string>;
    branches: Map<string, string>;
    /** lower-case email → employee id (work email or member email). */
    employees: Map<string, string>;
    numbers: Map<string, string>;
}

export interface Planned { row: number; action: 'create' | 'update' | 'skip'; employee_id?: string; data: Record<string, unknown>; email: string; first_name?: string; last_name?: string; manager_email?: string }
