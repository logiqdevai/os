import { DocumentSource, ModuleKey, RecordEntityType } from 'generated/prisma';

/** A file as received from multer or passed in by another module. */
export interface IncomingFile {
    buffer: Buffer;
    originalname: string;
    mimetype: string;
    size?: number;
}

/** Input for other modules attaching a generated or received file to one of their records. */
export interface AttachFileInput {
    buffer: Buffer;
    filename: string;
    mimetype: string;
    entity_type: RecordEntityType;
    entity_id: string;
    title?: string;
    folder_id?: string;
    project_id?: string;
    company_id?: string;
    category_id?: string;
    customer_visible?: boolean;
    /** Role of the document on the record (attachment, generated_pdf, signed, receipt …). */
    role?: string;
    source?: DocumentSource;
    source_module?: ModuleKey;
    /**
     * The calling module already authorized this write on its own record (e.g. 12 Messaging: the caller may post in the
     * channel). Skips the documents.documents.create check; size, type, quota, audit and events still apply.
     */
    authorized_by_module?: boolean;
}
