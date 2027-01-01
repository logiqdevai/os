import { SchemaField } from '@/shared/prisma-schema/interfaces/schema-model.interface';
import type { CopyCategoryKey } from '../organization-copy.categories';
import { OrganizationCopyStatus } from 'generated/prisma';

export interface CopyModel {
    model: string;
    /** Plural label for the summary, e.g. "Companies". */
    label: string;
}

export interface CopyPart {
    key: string;
    /** Read keys the creator needs in the source organization (all of them). */
    permissions: string[];
    models: CopyModel[];
}

export type Row = Record<string, unknown>;

/** The slice of a Prisma model delegate the engine uses (models are chosen at runtime by name). */
export interface Delegate {
    findMany(args: object): Promise<Row[]>;
    findFirst(args: object): Promise<Row | null>;
    findUnique(args: object): Promise<Row | null>;
    createMany(args: object): Promise<{ count: number }>;
    create(args: object): Promise<Row>;
    update(args: object): Promise<Row>;
    upsert(args: object): Promise<Row>;
}

export interface ForeignKey {
    target: string;
    required: boolean;
}

export interface ModelInfo {
    name: string;
    delegate: Delegate;
    /** Scalar and enum columns (Unsupported columns such as search vectors are left to the database). */
    columns: SchemaField[];
    /** Primary key columns; `['id']` for the usual uuid key. */
    idFields: string[];
    hasUuidId: boolean;
    orgField: SchemaField | undefined;
    fks: Map<string, ForeignKey>;
    uniques: string[][];
    hasDeletedAt: boolean;
}

export interface CopyEngineInput {
    source_organization_id: string;
    target_organization_id: string;
    /** Models to copy (any order; the engine sorts them by their required links). */
    models: string[];
    creator_user_id: string;
    source_creator_membership_id: string;
    target_creator_membership_id: string;
    /** Source row id → existing target row id that receives the source values instead of a new row (the headquarters). */
    premap?: Map<string, string>;
    /** Per model: change a copied row before it is written. */
    transform?: Record<string, (row: Row) => Row>;
    /**
     * Lists of defaults the new organization got from its starter data (task statuses, pipelines, …): when the source
     * has its own, the defaults are removed first so the copy replaces them instead of sitting next to them.
     */
    replace_defaults?: string[];
}

export interface CopyModelResult {
    created: number;
    updated: number;
    skipped: number;
}

export interface CopyEngineResult {
    models: Record<string, CopyModelResult>;
    /** Source id → target id of every copied row (used to map roles for invitations, spaces for access). */
    ids: Map<string, string>;
}

export interface CopySourceInput {
    organization_id: string;
    categories: CopyCategoryKey[];
}

export interface CopySummaryItem {
    label: string;
    count: number;
}

export interface CopyCategorySummary {
    category: CopyCategoryKey;
    label: string;
    /** Records copied (new ones plus defaults of the new organization that took the copied values). */
    records: number;
    items: CopySummaryItem[];
}

export interface CopyJobView {
    id: string;
    source_organization_id: string;
    source_organization_name: string;
    categories: string[];
    status: OrganizationCopyStatus;
    result: CopyCategorySummary[] | null;
    error: string | null;
    started_at: Date | null;
    finished_at: Date | null;
    created_at: Date;
}
