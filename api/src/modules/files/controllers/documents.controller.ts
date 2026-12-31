import type { IncomingFile } from '../services/documents.service';
import {
    Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query, StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { DocumentsService } from '../services/documents.service';
import { BulkDocumentsDto, DocumentQuery, DocumentQuerySchema, LegalHoldDto, MoveDocumentDto, RestoreVersionDto, UpdateDocumentDto, UploadFields, UploadFieldsSchema } from '../dto/documents.dto';
import { MAX_UPLOAD_BYTES } from '../utils/file-policy.utils';
import { BigIntInterceptor } from '../utils/serialize.utils';
import { streamable } from '../utils/streamable.utils';

const VersionQuerySchema = z.object({
    version_id: z.string().uuid().optional().describe('ID of a specific version of the document (UUID). Defaults to the current version.'),
    disposition: z.enum(['inline', 'attachment']).optional().describe('`attachment` (default) makes the browser download the file; `inline` displays it in the browser where the file type allows it.'),
});
type VersionQuery = z.infer<typeof VersionQuerySchema>;

const DOCUMENT_ID = { name: 'id', description: 'ID of the document (UUID).' };

/** Documents, versions, upload and download. Routing only. */
@ApiTags('Files · Documents')
@ApiBearerAuth()
@Controller('files')
@UseGuards(JwtGuard, PermissionsGuard)
@UseInterceptors(BigIntInterceptor)
export class DocumentsController {
    constructor(private readonly documents: DocumentsService) { }

    @Post('upload')
    @RequireAnyPermission('documents.documents.create', 'documents.documents.update')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        description: 'A `multipart/form-data` body with exactly one file in the `file` part. All other parts are optional text fields.',
        schema: {
            type: 'object',
            required: ['file'],
            properties: {
                file: { type: 'string', format: 'binary', description: 'The file to upload.' },
                document_id: { type: 'string', format: 'uuid', description: 'Upload a new version of this existing document instead of creating a new one. Placement fields are ignored when set.' },
                folder_id: { type: 'string', format: 'uuid', description: 'Folder to put the new document in. Omit for the top level. The folder also supplies defaults for scope, category, branch, team, project, customer and customer visibility.' },
                title: { type: 'string', maxLength: 255, description: 'Display title. Defaults to the file name without its extension.' },
                description: { type: 'string', maxLength: 5000, description: 'Free-text description.' },
                category_id: { type: 'string', format: 'uuid', description: "Document category. Defaults to the folder's default category; the category can set sensitivity, customer visibility and a retention policy." },
                scope: { type: 'string', enum: ['ORGANIZATION', 'BRANCH', 'TEAM', 'PROJECT', 'CUSTOMER', 'EMPLOYEE', 'RECORD'], description: 'Visibility scope. Defaults to the folder scope, then `PROJECT` or `CUSTOMER` when a project or customer is given, else `ORGANIZATION`. Always `RECORD` when `entity_type` is set.' },
                branch_id: { type: 'string', format: 'uuid', description: 'Branch the document belongs to.' },
                team_id: { type: 'string', format: 'uuid', description: 'Team the document belongs to.' },
                project_id: { type: 'string', format: 'uuid', description: 'Project the document belongs to.' },
                company_id: { type: 'string', format: 'uuid', description: 'Customer (CRM company) the document belongs to.' },
                entity_type: { type: 'string', description: 'Type of the business record to attach the file to (for example `TASK` or `INVOICE`). Send together with `entity_id`.' },
                entity_id: { type: 'string', format: 'uuid', description: 'ID of the business record to attach the file to.' },
                change_note: { type: 'string', maxLength: 1000, description: 'Note stored on the new version, shown in the version history.' },
                customer_visible: { type: 'boolean', description: 'Whether customers can see the document in the client portal. Accepts `true`/`false` or `1`/`0`.' },
                is_sensitive: { type: 'boolean', description: 'Marks the document as sensitive: views and downloads are audited and public links are not allowed. Accepts `true`/`false` or `1`/`0`.' },
                batch_id: { type: 'string', format: 'uuid', description: 'Client-chosen ID grouping several uploads of one batch.' },
            },
        },
    })
    @ApiOperation({
        summary: 'Upload a file',
        description: [
            'Uploads one file as a new document, or as a new version of an existing document when you send `document_id`. Send the file in the multipart part `file`.',
            '',
            'Creating a document needs `documents.documents.create`; adding a version needs `documents.documents.update`. A new version becomes the current version, and a document that was `APPROVED` goes back to `ACTIVE` because the new version needs its own approval. Sending `entity_type` and `entity_id` attaches the document to that record.',
            '',
            'The file is checked against the organization file policy and storage quota:',
            '',
            '- `400` `file_required`, `file_empty`, `file_type_blocked` (blocked extension or executable content), `file_content_mismatch` or `file_type_not_allowed`',
            '- `413` `file_too_large` or `storage_quota_exceeded`',
            '- `404` `document_not_found`, `folder_not_found`, `category_not_found` or `reference_not_found`',
            '',
            'Records an audit event and publishes `documents.document.uploaded` (or `documents.document.version_created`) to webhooks and automations. Returns the document.',
        ].join('\n'),
    })
    upload(@CurrentOrg() ctx: OrgContext, @UploadedFile() file: IncomingFile, @Body(new ZodValidationPipe(UploadFieldsSchema)) fields: UploadFields) {
        // Multer decodes header values as latin1; restore UTF-8 file names.
        if (file?.originalname) file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
        return this.documents.upload(ctx, file, fields);
    }

    @Get('documents')
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'List documents',
        description: [
            'Returns a paginated list of the documents you can see. Without a broader scope on `documents.documents.read` you see documents of your branches, teams, projects and customers, documents you own and documents shared with you or your teams. Employee (HR) documents also need `employees.documents.read`.',
            '',
            '**Filters.** Archived documents are hidden unless you pass `status=ARCHIVED`; `status=DELETED` lists the Files trash instead. Filter by `folder_id` (`root` for documents without a folder, `recursive=true` to include subfolders), `type`, `category_id`, `scope`, owner, project, customer, `favorites` or `legal_hold`. `entity_type` plus `entity_id` returns the files attached to a business record.',
            '',
            '**Search.** `search` matches title, file name and description (case-insensitive) and exact keywords.',
            '',
            '**Sorting.** `order_by` accepts `title`, `created_at`, `updated_at`, `size` and `deleted_at`; the default is `updated_at` (or `deleted_at` for the trash). Each row includes the current version, category, folder, owner, `type_group`, `is_favorite` and counts of versions and active shares.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(DocumentQuerySchema)) query: DocumentQuery) {
        return this.documents.findAll(ctx, query);
    }

    @Get('recent')
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'List recently opened documents',
        description: 'Returns up to 30 documents you opened most recently, newest first, with `last_accessed_at` and `access_count` for each. Opening a document with Get a document updates this list. Documents you can no longer see or that are in the trash are left out. Only available to organization members (`400` `membership_required` otherwise).',
    })
    recent(@CurrentOrg() ctx: OrgContext) {
        return this.documents.listRecent(ctx);
    }

    @Get('favorites')
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'List favorite documents and folders',
        description: 'Returns your personal favorites, newest first, split into `documents` and `folders`. Folders include their number of documents. Favorites are personal to your membership (`400` `membership_required` for callers without one).',
    })
    favorites(@CurrentOrg() ctx: OrgContext) {
        return this.documents.listFavorites(ctx);
    }

    @Get('storage-usage')
    @RequirePermission('documents.storage.manage')
    @ApiOperation({
        summary: 'Get storage usage',
        description: [
            'Returns how much file storage the organization uses, for capacity planning and clean-up.',
            '',
            'The response includes `used_bytes` (all versions, including the trash), the quota (`quota_bytes` and `quota_enforcement`, both `null` when no quota is set), document and version counts, the size of the trash, totals by file type (`by_type`) and by category (`by_category`), and the 10 largest documents you can see.',
            '',
            'Every total covers the whole organization, so `documents.storage.manage` must apply organization-wide; a grant limited to a branch, team, project or customer returns `403` `storage_usage_org_scope_required`.',
        ].join('\n'),
    })
    storageUsage(@CurrentOrg() ctx: OrgContext) {
        return this.documents.storageUsage(ctx);
    }

    @Post('documents/bulk')
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'Run a bulk action on documents',
        description: [
            'Archives, moves to the trash, restores or moves up to 200 documents in one request. IDs beyond the first 200 are ignored.',
            '',
            'Each document is processed on its own with the same rules as the single-document endpoint, and each action checks its own permission: `documents.documents.archive` for `archive`, `documents.documents.delete` for `delete`, `documents.documents.restore` for `restore` and `documents.documents.update` for `move` (to `folder_id`, or the top level when it is null).',
            '',
            'One failing document does not stop the others. The response lists `results` (`id`, `ok` and an `error` message when it failed) with `succeeded` and `failed` counts. Records one summary audit event on top of the per-document events.',
        ].join('\n'),
    })
    bulk(@CurrentOrg() ctx: OrgContext, @Body() dto: BulkDocumentsDto) {
        return this.documents.bulk(ctx, dto);
    }

    @Get('documents/:id')
    @RequirePermission('documents.documents.read')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Get a document',
        description: [
            'Returns one document with its current version (including previews and author), category, folder, owner, project, customer, retention policy and the business records it is attached to. Documents in the trash can be read too.',
            '',
            'The response adds `breadcrumbs` (folder path from the top), `effective_legal_hold` (set on the document itself or inherited from a folder above it) and `is_favorite`.',
            '',
            'Reading a document adds it to your recently opened documents. Viewing a document marked sensitive records a `document.viewed` audit event. Returns `404` `document_not_found` when the document does not exist or you cannot see it.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.findOne(ctx, id);
    }

    @Patch('documents/:id')
    @RequirePermission('documents.documents.update')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Update a document',
        description: [
            'Updates the metadata of a document: title, description, category, customer visibility, sensitivity, keywords and owner. Only the fields you send change. The file itself changes only by uploading a new version.',
            '',
            'Keywords are trimmed and stored in lowercase; send `category_id: null` to remove the category. Returns `404` `category_not_found` or `membership_not_found` for unknown references.',
            '',
            'Records a `document.updated` audit event with the before and after values and publishes `documents.document.updated`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDocumentDto) {
        return this.documents.update(ctx, id, dto);
    }

    @Post('documents/:id/move')
    @RequirePermission('documents.documents.update')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Move a document',
        description: 'Moves a document into another folder, or to the top level when `folder_id` is null. The document keeps its ID, versions, shares and links. The destination must be a folder you can see (`404` `folder_not_found` otherwise). Records a `document.moved` audit event and publishes `documents.document.moved`.',
    })
    move(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: MoveDocumentDto) {
        return this.documents.move(ctx, id, dto.folder_id ?? null);
    }

    @Post('documents/:id/archive')
    @RequirePermission('documents.documents.archive')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Archive a document',
        description: 'Sets the document status to `ARCHIVED`. Archived documents stay readable but are hidden from the default document list (filter with `status=ARCHIVED`). Archiving is never purged and can be undone with Unarchive a document. Records a `document.archived` audit event and publishes `documents.document.archived`.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.archive(ctx, id);
    }

    @Post('documents/:id/unarchive')
    @RequirePermission('documents.documents.archive')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Unarchive a document',
        description: 'Brings an archived document back: its status returns to `APPROVED` when its approval status is approved, otherwise to `ACTIVE`. Returns `409` `document_not_archived` when the document is not archived. Records a `document.unarchived` audit event and publishes `documents.document.unarchived`.',
    })
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.unarchive(ctx, id);
    }

    @Delete('documents/:id')
    @RequirePermission('documents.documents.delete')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Move a document to the trash',
        description: [
            "Moves a document to the Files trash. It can be restored until the organization's Files trash period ends; after that the daily clean-up deletes the record and all stored versions permanently. The response includes `purge_at`, when that will happen.",
            '',
            'Returns `409` `document_legal_hold` when the document or a folder above it is under legal hold, and `409` `document_version_locked` when another module locked one of its versions (for example a signed contract).',
            '',
            'Records a `document.trashed` audit event and publishes `documents.document.trashed`.',
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.softDelete(ctx, id);
    }

    @Post('documents/:id/restore')
    @RequirePermission('documents.documents.restore')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Restore a document from the trash',
        description: 'Takes a document out of the Files trash. It returns to the status it had: `ARCHIVED` if it was archived, `APPROVED` if its approval status is approved, otherwise `ACTIVE`. Returns `409` `document_not_deleted` when the document is not in the trash. Records a `document.restored_from_trash` audit event and publishes `documents.document.restored_from_trash`.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.restore(ctx, id);
    }

    @Get('documents/:id/versions')
    @RequirePermission('documents.documents.read')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'List versions of a document',
        description: 'Returns every version of a document, newest first, with version number, file name, MIME type, size, SHA-256 checksum, status, scan status, change note, author, preview status and the number of approvals. Versions are immutable; restoring an older version creates a new one. Also works for documents in the trash.',
    })
    versions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.listVersions(ctx, id);
    }

    @Post('documents/:id/versions/:versionId/restore')
    @RequirePermission('documents.documents.update')
    @ApiParam(DOCUMENT_ID)
    @ApiParam({ name: 'versionId', description: 'ID of the older version to restore (UUID).' })
    @ApiOperation({
        summary: 'Restore an older version',
        description: [
            'Makes an older version current again by creating a new version that points at the same stored file. History is never rewritten: the version list keeps every earlier version, and the new one records which version it was restored from.',
            '',
            'The change note defaults to "Restored from version N". A document that was `APPROVED` goes back to `ACTIVE`. Returns `404` `version_not_found` or `409` `version_is_current`. Records a `document.version_restored` audit event, publishes `documents.document.version_created` and returns the new version.',
        ].join('\n'),
    })
    restoreVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string, @Body() dto: RestoreVersionDto) {
        return this.documents.restoreVersion(ctx, id, versionId, dto.change_note);
    }

    @Get('documents/:id/download-url')
    @RequirePermission('documents.documents.read')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Create a signed download URL',
        description: [
            'Returns a short-lived signed URL path (`path`, relative to the API base URL) that serves the file without an `Authorization` header. Use it where you cannot send a bearer token, such as `<a href>`, `<img src>` or a link handed to a browser. The link expires at `expires_at`, set by the organization signed-URL lifetime.',
            '',
            'Choose a version with `version_id` and how the browser treats the file with `disposition`. The response also includes `filename`, `mimetype` and `size_bytes`.',
            '',
            'Returns `409` `version_unavailable` when the version is not available (for example quarantined). Issuing an `attachment` link for a sensitive document records a `document.downloaded` audit event.',
        ].join('\n'),
    })
    downloadUrl(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(VersionQuerySchema)) query: VersionQuery) {
        return this.documents.issueDownloadUrl(ctx, id, query);
    }

    @Get('documents/:id/download')
    @RequirePermission('documents.documents.read')
    @Header('X-Content-Type-Options', 'nosniff')
    @Header('Cache-Control', 'private, no-store')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Download a document',
        description: [
            'Streams the file bytes of the current version, or of `version_id`, as an attachment. Use this from server-side integrations that authenticate with a bearer token or API key; for browser links use Create a signed download URL.',
            '',
            'The response carries the original file name in `Content-Disposition`. HTML, SVG, XML and script files are always served as downloads, never rendered. The `disposition` query parameter is ignored here.',
            '',
            'Returns `409` `version_unavailable` when the version is not available. Downloading a sensitive document records a `document.downloaded` audit event.',
        ].join('\n'),
    })
    async download(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(VersionQuerySchema)) query: VersionQuery): Promise<StreamableFile> {
        return streamable(await this.documents.streamForCaller(ctx, id, query.version_id));
    }

    @Get('documents/:id/preview')
    @RequirePermission('documents.documents.read')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Get a document preview',
        description: [
            'Returns preview information for the current version, or for `version_id`: `kind`, `status`, `mimetype` and, when the preview is ready, a signed inline URL `path` with its `expires_at`.',
            '',
            'When the file type has no preview, `status` is `UNSUPPORTED` and `path` is null; offer a download instead. Returns `409` `version_unavailable` when the version is not available. The `disposition` query parameter is ignored.',
        ].join('\n'),
    })
    preview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(VersionQuerySchema)) query: VersionQuery) {
        return this.documents.preview(ctx, id, query.version_id);
    }

    @Post('documents/:id/favorite')
    @RequirePermission('documents.documents.read')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Add a document to favorites',
        description: 'Adds the document to your personal favorites. Idempotent: adding a favorite twice has no effect. Returns `{ "is_favorite": true }`. Needs a membership (`400` `membership_required`).',
    })
    favorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.favorite(ctx, id, true);
    }

    @Delete('documents/:id/favorite')
    @RequirePermission('documents.documents.read')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Remove a document from favorites',
        description: 'Removes the document from your personal favorites. Idempotent: removing a document that is not a favorite succeeds. Returns `{ "is_favorite": false }`.',
    })
    unfavorite(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.favorite(ctx, id, false);
    }

    @Post('documents/:id/legal-hold')
    @RequirePermission('documents.legal_hold.manage')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Place a legal hold on a document',
        description: 'Puts the document under legal hold with a required `reason`. While held, the document cannot be moved to the trash, and permanent deletion (by a deletion request or the trash clean-up) is refused. Also works on documents already in the trash, which then cannot be purged. Sending it again replaces the reason. Records a `document.legal_hold_set` audit event and publishes `documents.legal_hold.set`.',
    })
    setHold(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: LegalHoldDto) {
        return this.documents.setLegalHold(ctx, id, dto.reason);
    }

    @Delete('documents/:id/legal-hold')
    @RequirePermission('documents.legal_hold.manage')
    @ApiParam(DOCUMENT_ID)
    @ApiOperation({
        summary: 'Release a document legal hold',
        description: "Removes the legal hold placed on the document itself. A hold inherited from a folder above it stays in force until that folder's hold is released. Returns `409` `document_not_held` when the document has no hold of its own. Records a `document.legal_hold_released` audit event and publishes `documents.legal_hold.released`.",
    })
    releaseHold(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.documents.releaseLegalHold(ctx, id);
    }
}
