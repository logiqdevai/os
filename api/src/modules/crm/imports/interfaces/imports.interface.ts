import { CustomFieldDefinition } from 'generated/prisma';

export type Plan = 'create' | 'update' | 'skip' | 'error';

export interface RowResult { row: number; plan: Plan; message?: string; label?: string; existing_id?: string }

export interface Lookups {
    defs: CustomFieldDefinition[];
    members: Map<string, string>;
    sources: Map<string, string>;
    lifecycle: Map<string, string>;
    statuses: Map<string, string>;
    dealTypes: Map<string, string>;
    pipelines: { id: string; name: string; currency: string | null; is_default: boolean; stages: { id: string; name: string; probability: number; forecast_category: string; is_won: boolean; is_lost: boolean }[] }[];
    companies: Map<string, string | null>;
    currency: string;
}

export interface BuiltRow { data: Record<string, unknown>; custom: Record<string, unknown>; errors: string[]; label: string }
