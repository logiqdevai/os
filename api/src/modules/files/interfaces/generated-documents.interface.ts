import { ModuleKey, RecordEntityType } from 'generated/prisma';

export interface StorePdfInput {
    buffer: Buffer;
    filename: string;
    title: string;
    entity_type: RecordEntityType;
    entity_id: string;
    source_module: ModuleKey;
    /** generated_pdf | signed | certificate … */
    role: string;
    company_id?: string | null;
    project_id?: string | null;
    customer_visible?: boolean;
    /** Add a new version to this document instead of creating another one. */
    document_id?: string | null;
}
