import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { DocumentScope, DocumentSource, DocumentStatus, ModuleKey, RecordEntityType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish, csv } from '@/shared/utils/pagination/pagination.utils';

const boolField = z.preprocess((v) => (v === 'true' || v === '1' ? true : v === 'false' || v === '0' ? false : v), z.boolean()).optional();

/**
 * Multipart fields of `POST /files/upload` (sent next to the `file` part). Multipart values are strings,
 * so this is a zod schema (also used by the MCP-free attach API of other modules).
 */
export const UploadFieldsSchema = z.object({
    /** Add a new version to this document instead of creating one. */
    document_id: z.string().uuid().optional().describe('Upload a new version of this existing document instead of creating a new one. Placement fields are ignored when set.'),
    folder_id: z.string().uuid().optional().describe('Folder to put the new document in. Omit for the top level. The folder supplies defaults for scope, category, branch, team, project, customer and customer visibility.'),
    title: z.string().trim().min(1).max(255).optional().describe('Display title. Defaults to the file name without its extension.'),
    description: z.string().max(5000).optional().describe('Free-text description.'),
    category_id: z.string().uuid().optional().describe("Document category. Defaults to the folder's default category."),
    scope: z.nativeEnum(DocumentScope).optional().describe('Visibility scope. Defaults to the folder scope, then `PROJECT` or `CUSTOMER` when a project or customer is given, else `ORGANIZATION`. Always `RECORD` when `entity_type` is set.'),
    branch_id: z.string().uuid().optional().describe('Branch the document belongs to.'),
    team_id: z.string().uuid().optional().describe('Team the document belongs to.'),
    project_id: z.string().uuid().optional().describe('Project the document belongs to.'),
    company_id: z.string().uuid().optional().describe('Customer (CRM company) the document belongs to.'),
    /** Attach to a business record (RECORD scope): entity_type + entity_id. */
    entity_type: z.nativeEnum(RecordEntityType).optional().describe('Type of the business record to attach the file to. Send together with `entity_id`.'),
    entity_id: z.string().uuid().optional().describe('ID of the business record to attach the file to.'),
    change_note: z.string().max(1000).optional().describe('Note stored on the new version, shown in the version history.'),
    customer_visible: boolField.describe('Whether customers can see the document in the client portal. Accepts `true`/`false` or `1`/`0`.'),
    is_sensitive: boolField.describe('Marks the document as sensitive: views and downloads are audited and public links are not allowed.'),
    batch_id: z.string().uuid().optional().describe('Client-chosen ID grouping several uploads of one batch.'),
});
export type UploadFields = z.infer<typeof UploadFieldsSchema>;

export const DocumentQuerySchema = BaseListQuerySchema.extend({
    /** `root` = documents without a folder. */
    folder_id: z.union([z.string().uuid(), z.literal('root')]).optional().describe('Only documents in this folder (UUID), or `root` for documents without a folder.'),
    /** Include documents of subfolders too. */
    recursive: boolish.describe('With `folder_id`, also include documents in all subfolders.'),
    scope: z.nativeEnum(DocumentScope).optional().describe('Only documents with this visibility scope.'),
    status: z.nativeEnum(DocumentStatus).optional().describe('Only documents with this status. Archived documents are hidden unless you pass `ARCHIVED`; `DELETED` lists the Files trash.'),
    category_id: z.string().uuid().optional().describe('Only documents in this category.'),
    type: z.enum(['image', 'pdf', 'document', 'spreadsheet', 'presentation', 'video', 'audio', 'archive', 'text']).optional().describe('Only documents of this file type group, matched on MIME type.'),
    owner_membership_id: z.string().uuid().optional().describe('Only documents owned by this member (membership ID).'),
    project_id: z.string().uuid().optional().describe('Only documents of this project.'),
    company_id: z.string().uuid().optional().describe('Only documents of this customer (CRM company).'),
    entity_type: z.nativeEnum(RecordEntityType).optional().describe('With `entity_id`: only files attached to this business record.'),
    entity_id: z.string().uuid().optional().describe('With `entity_type`: ID of the business record whose files to list.'),
    source: csv(z.nativeEnum(DocumentSource)).meta({ description: 'Only documents that arrived this way. Comma-separated: `UPLOAD`, `URL_IMPORT`, `PORTAL_UPLOAD`, `EMAIL_CAPTURE`, `GENERATED`, `OCR_INTAKE`, `EXTERNAL_LINK`, `API`.', example: 'GENERATED,PORTAL_UPLOAD' }),
    source_module: csv(z.union([z.nativeEnum(ModuleKey), z.literal('none')])).meta({ description: 'Only documents created by one of these modules (for example `PROPOSALS` for proposal PDFs, `CONTRACTS`, `FINANCE` for invoices, `TASKS`, `CUSTOMER_PORTAL`). Comma-separated; `none` matches documents added in Files itself.', example: 'PROPOSALS,CONTRACTS' }),
    favorites: boolish.describe('`true` returns only your favorite documents.'),
    legal_hold: boolish.describe('`true` returns only documents with their own legal hold; `false` only documents without one.'),
});
export type DocumentQuery = z.infer<typeof DocumentQuerySchema>;

export class UpdateDocumentDto {
    @ApiProperty({ required: false, description: 'Display title.' })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(255)
    title?: string;

    @ApiProperty({ required: false, description: 'Free-text description.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    description?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Document category ID. Send `null` to remove the category.' })
    @IsOptional()
    @IsUUID()
    category_id?: string | null;

    @ApiProperty({ required: false, description: 'Whether customers can see the document in the client portal.' })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false, description: 'Marks the document as sensitive: views and downloads are audited and public links are not allowed.' })
    @IsOptional()
    @IsBoolean()
    is_sensitive?: boolean;

    @ApiProperty({ required: false, type: [String], description: 'Search keywords. Replaces the whole list; values are trimmed and stored in lowercase.', example: ['contract', 'acme'] })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    keywords?: string[];

    @ApiProperty({ required: false, description: 'Membership ID of the new owner.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;
}

export const UpdateDocumentSchema = z.object({
    title: z.string().min(1).max(255).optional().describe('Display title.'),
    description: z.string().max(5000).optional().describe('Free-text description.'),
    category_id: z.string().uuid().nullable().optional().describe('Document category ID. Send `null` to remove the category.'),
    customer_visible: z.boolean().optional().describe('Whether customers can see the document in the client portal.'),
    is_sensitive: z.boolean().optional().describe('Marks the document as sensitive.'),
    keywords: z.array(z.string()).optional().describe('Search keywords. Replaces the whole list.'),
    owner_membership_id: z.string().uuid().optional().describe('Membership ID of the new owner.'),
});

export class MoveDocumentDto {
    @ApiProperty({ nullable: true, description: 'ID of the destination folder, or `null` to move the document to the top level.' })
    @IsOptional()
    @IsUUID()
    folder_id: string | null;
}

export class LegalHoldDto {
    @ApiProperty({ example: 'Dispute with supplier — keep all correspondence', description: 'Why the hold is placed (3–1000 characters). Stored with the hold and in the audit log.' })
    @IsString()
    @MinLength(3)
    @MaxLength(1000)
    reason: string;
}

@ApiSchema({ name: 'FileRestoreVersionDto' })
export class RestoreVersionDto {
    @ApiProperty({ required: false, description: 'Note for the new version. Defaults to "Restored from version N".' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    change_note?: string;
}

export class BulkDocumentsDto {
    @ApiProperty({ type: [String], description: 'Document IDs to process. Only the first 200 are used.' })
    @IsArray()
    @IsUUID('all', { each: true })
    ids: string[];

    @ApiProperty({ enum: ['archive', 'delete', 'restore', 'move'], description: '`archive` archives, `delete` moves to the trash, `restore` restores from the trash, `move` moves to `folder_id`.' })
    @IsEnum(['archive', 'delete', 'restore', 'move'])
    action: 'archive' | 'delete' | 'restore' | 'move';

    @ApiProperty({ required: false, nullable: true, description: 'Destination folder for `move`; `null` or omitted moves to the top level. Ignored by other actions.' })
    @IsOptional()
    @IsUUID()
    folder_id?: string | null;
}

export const VersionQuerySchema = z.object({
    version_id: z.string().uuid().optional().describe('ID of a specific version of the document (UUID). Defaults to the current version.'),
    disposition: z.enum(['inline', 'attachment']).optional().describe('`attachment` (default) makes the browser download the file; `inline` displays it in the browser where the file type allows it.'),
});

export type VersionQuery = z.infer<typeof VersionQuerySchema>;

/** MCP twin of LegalHoldDto. */
export const LegalHoldSchema = z.object({
    reason: z.string().min(3).max(1000).describe('Why the hold is placed (3–1000 characters). Stored with the hold and in the audit log.'),
});

/** MCP twin of RestoreVersionDto. */
export const RestoreVersionSchema = z.object({
    change_note: z.string().max(1000).optional().describe('Note for the new version. Defaults to "Restored from version N".'),
});

/** MCP twin of BulkDocumentsDto. */
export const BulkDocumentsSchema = z.object({
    ids: z.array(z.string().uuid()).describe('Document IDs to process. Only the first 200 are used.'),
    action: z.enum(['archive', 'delete', 'restore', 'move']).describe('`archive` archives, `delete` moves to the trash, `restore` restores from the trash, `move` moves to `folder_id`.'),
    folder_id: z.string().uuid().nullable().optional().describe('Destination folder for `move`; `null` or omitted moves to the top level. Ignored by other actions.'),
});
