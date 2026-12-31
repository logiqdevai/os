import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import type { IncomingFile } from '@/modules/files/services/documents.service';
import { MAX_UPLOAD_BYTES } from '@/modules/files/utils/file-policy.utils';
import { IMPORT_REVIEW, LedgerImportsService } from './services/ledger-imports.service';
import * as S from './dto/ledger.schemas';

/** Multer decodes header values as latin1; restore UTF-8 file names. */
const utf8Name = (file: IncomingFile | undefined) => {
    if (file?.originalname) file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
    return file;
};

/**
 * 09 "Invoice Upload & Automatic Processing" — supplier invoices and receipts read by the organization's own AI key and
 * verified by a person. Every endpoint needs finance.invoice_imports.review; approving also needs the create key of the
 * record type (checked in the service). MCP tools call the same service methods.
 */
@ApiTags('Ledger · Invoice imports')
@ApiBearerAuth()
@Controller('ledger/imports')
@UseGuards(JwtGuard, PermissionsGuard)
export class LedgerImportsController {
    constructor(private readonly imports: LedgerImportsService) { }

    @Get()
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'List invoice imports',
        description: [
            'Returns a paginated list of supplier invoices and receipts uploaded for automatic reading, newest first, with their extracted supplier, invoice number, dates, amounts and matched company.',
            '',
            '`status` takes one or more statuses, comma-separated; `record_type` filters by `EXPENSE` or `INCOME`; `search` matches the file name, supplier name and invoice number. `order_by` accepts `created_at` (default), `invoice_date`, `gross_amount` or `status`.',
            '',
            'The response adds `counts` per status over all imports and `ai` telling whether AI reading is enabled in the ledger settings and an AI connection of your organization is configured.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ImportQuerySchema)) query: S.ImportQuery) {
        return this.imports.findAll(ctx, query);
    }

    @Post()
    @RequirePermission(IMPORT_REVIEW)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data', 'application/json')
    @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary', description: 'The invoice or receipt file (multipart requests). Send this or `document_id`.' }, record_type: { type: 'string', enum: ['EXPENSE', 'INCOME'], description: 'Kind of record the document should become. Default: `EXPENSE`.' }, document_id: { type: 'string', format: 'uuid', description: 'ID of a file already stored in Files. Send this or `file`.' } } } })
    @ApiOperation({
        summary: 'Upload a supplier invoice for reading',
        description: [
            'Uploads a supplier invoice or receipt for automatic reading. Send the file as `multipart/form-data` (part `file`), or send JSON with `document_id` for a file already stored in Files (`400` `file_required` with neither). `record_type` defaults to `EXPENSE`.',
            '',
            "The import starts as `UPLOADED` and is read in the background with your organization's own AI connection: it moves to `PROCESSING`, then `PENDING_REVIEW` with the extracted values, or `FAILED`. When duplicate detection is on and the same file was already imported, it becomes `DUPLICATE`. Nothing is booked until someone approves it. Returns the import.",
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @UploadedFile() file: IncomingFile | undefined, @Body(new ZodValidationPipe(S.CreateImportSchema)) dto: S.CreateImportDto) {
        return this.imports.create(ctx, utf8Name(file), dto);
    }

    @Get(':id')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'Get an invoice import',
        description: 'Returns one invoice import with its extracted values and lines, payment information, matched supplier and suggested category, duplicate links, the record created from it, the stored file (`document`: name, type and size) and the `ai` availability flags. Answers `404` `invoice_import_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice import (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.findOne(ctx, id);
    }

    @Get(':id/file/url')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'Get a download URL for the imported file',
        description: 'Returns a short-lived signed URL of the uploaded file. Use `disposition=inline` to preview it next to the extracted values and `attachment` (default) to download it.',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice import (UUID).' })
    fileUrl(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(S.AttachmentUrlQuerySchema)) q: z.infer<typeof S.AttachmentUrlQuerySchema>) {
        return this.imports.fileUrl(ctx, id, q.disposition ?? 'attachment');
    }

    @Patch(':id')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'Correct the extracted values of an import',
        description: 'Updates the extracted values of an import under review (supplier, invoice number, dates, currency, amounts, payment information, notes); only the fields you send change and `lines`, when sent, replace all lines. Only `PENDING_REVIEW`, `FAILED` and `DUPLICATE` imports can be edited (`409` `invoice_import_not_open`). Returns the import.',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice import (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateImportSchema)) dto: S.UpdateImportDto) {
        return this.imports.update(ctx, id, dto);
    }

    @Post(':id/approve')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'Approve an import and create its record',
        description: [
            'Creates the income or expense record from the reviewed values. Values sent in the body override the extracted ones first, and the record-only fields (category, project, branch, payment method, VAT treatment) are chosen here. Needs permission to create records of the import type.',
            '',
            'The record (source `SUPPLIER_INVOICE_IMPORT`) follows the normal ledger rules, including VAT, closed periods and approval. The original file is attached to it (`attachment_kind`; default `INVOICE`, or `RECEIPT` for an expense without an invoice number). For expenses matched to a supplier, `remember_supplier` (default `true`) saves the supplier alias and category on its supplier profile.',
            '',
            'Errors: `409` `invoice_import_not_open`; `409` `invoice_import_duplicate` when a record with the same supplier, invoice number and gross amount exists (send `allow_duplicate: true` to go ahead); `400` `invoice_import_date_required`, `invoice_import_amount_required`, `invoice_import_amounts_mismatch` or `invoice_import_lines_mismatch` when the values are incomplete or do not add up. Returns `{ import, record }`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice import (UUID).' })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.ApproveImportSchema)) dto: S.ApproveImportDto) {
        return this.imports.approve(ctx, id, dto);
    }

    @Post(':id/reject')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'Reject an import',
        description: 'Rejects an import under review with a note: it becomes `REJECTED` and no record is created. The file stays in Files. Only `PENDING_REVIEW`, `FAILED` and `DUPLICATE` imports can be rejected (`409` `invoice_import_not_open`).',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice import (UUID).' })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.RejectImportSchema)) dto: z.infer<typeof S.RejectImportSchema>) {
        return this.imports.reject(ctx, id, dto.review_notes);
    }

    @Post(':id/mark-duplicate')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'Mark an import as a duplicate',
        description: 'Marks an import as `DUPLICATE` of an existing ledger record or another import, with an optional note, so it is not booked twice. Answers `404` `ledger_record_not_found` or `invoice_import_not_found` for unknown targets (an import cannot duplicate itself). Returns the import.',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice import (UUID).' })
    markDuplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.MarkDuplicateSchema)) dto: S.MarkDuplicateDto) {
        return this.imports.markDuplicate(ctx, id, dto);
    }

    @Post(':id/retry')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'Read an import again',
        description: 'Queues the file of an import to be read by AI again, for example after a failure or after configuring the AI connection. Approved and rejected imports cannot be retried, nor imports still being read (a read counts as stuck after 10 minutes); these answer `409` `invoice_import_not_open`. Returns the import.',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice import (UUID).' })
    retry(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.retry(ctx, id);
    }

    @Delete(':id')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({
        summary: 'Discard an import',
        description: 'Permanently deletes an import that did not become a record. The file stays in Files. Approved imports and imports being read answer `409` `invoice_import_not_deletable`. Returns `{ "success": true }`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the invoice import (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.remove(ctx, id);
    }
}
