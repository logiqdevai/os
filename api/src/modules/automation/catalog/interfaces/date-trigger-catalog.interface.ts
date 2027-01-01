import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { CatalogField } from './trigger-catalog.interface';
import { PrismaService } from '@/core/databases/prisma/prisma.service';

/** One record whose date falls in the scanned window. `payload` is exposed to templates as `event.payload`. */
export interface DateRecord {
    id: string;
    date: Date;
    payload: Record<string, unknown>;
}

/**
 * 20 §3 — a date field the DATE_RELATIVE trigger can watch ("3 days before task due date").
 * Trigger key = `date.<key>`; config = `{ offset_days, direction: 'before' | 'after' | 'on' }`.
 */
export interface DateTriggerSource {
    key: string;
    module: ModuleKey;
    entity_type: RecordEntityType;
    name: string;
    /** Label of the watched date, used in the builder ("due date"). */
    date_label: string;
    description: string;
    required_permission: string;
    fields: CatalogField[];
    sample_payload: Record<string, unknown>;
    /** Open records of the organization whose watched date is in [from, to] (UTC calendar days). */
    find: (prisma: PrismaService, organizationId: string, from: Date, to: Date) => Promise<DateRecord[]>;
}

export type DateDirection = 'before' | 'after' | 'on';

export interface DateTriggerConfig {
    offset_days: number;
    direction: DateDirection;
}
