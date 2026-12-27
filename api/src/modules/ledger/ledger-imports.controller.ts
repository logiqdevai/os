import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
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
    @ApiOperation({ summary: 'List invoice imports (status, record type, search) with counts per status and whether AI reading is available' })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(S.ImportQuerySchema)) query: S.ImportQuery) {
        return this.imports.findAll(ctx, query);
    }

    @Post()
    @RequirePermission(IMPORT_REVIEW)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data', 'application/json')
    @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' }, record_type: { type: 'string', enum: ['EXPENSE', 'INCOME'] }, document_id: { type: 'string', format: 'uuid' } } } })
    @ApiOperation({ summary: 'Upload a supplier invoice or receipt (multipart "file", or {document_id}); AI reads it in the background' })
    create(@CurrentOrg() ctx: OrgContext, @UploadedFile() file: IncomingFile | undefined, @Body(new ZodValidationPipe(S.CreateImportSchema)) dto: S.CreateImportDto) {
        return this.imports.create(ctx, utf8Name(file), dto);
    }

    @Get(':id')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({ summary: 'One import with its extracted values, lines, matched supplier, duplicate hints and file info' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.findOne(ctx, id);
    }

    @Get(':id/file/url')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({ summary: 'Short-lived signed URL of the uploaded file (disposition inline for previews, attachment for downloads)' })
    fileUrl(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(S.AttachmentUrlQuerySchema)) q: z.infer<typeof S.AttachmentUrlQuerySchema>) {
        return this.imports.fileUrl(ctx, id, q.disposition ?? 'attachment');
    }

    @Patch(':id')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({ summary: 'Edit the extracted values (lines replace all lines)' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.UpdateImportSchema)) dto: S.UpdateImportDto) {
        return this.imports.update(ctx, id, dto);
    }

    @Post(':id/approve')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({ summary: 'Create the income / expense record from the reviewed values and attach the original file' })
    approve(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.ApproveImportSchema)) dto: S.ApproveImportDto) {
        return this.imports.approve(ctx, id, dto);
    }

    @Post(':id/reject')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({ summary: 'Reject the import with a note (no record is created)' })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.RejectImportSchema)) dto: z.infer<typeof S.RejectImportSchema>) {
        return this.imports.reject(ctx, id, dto.review_notes);
    }

    @Post(':id/mark-duplicate')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({ summary: 'Mark the import as a duplicate of an existing record or import' })
    markDuplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(S.MarkDuplicateSchema)) dto: S.MarkDuplicateDto) {
        return this.imports.markDuplicate(ctx, id, dto);
    }

    @Post(':id/retry')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({ summary: 'Read the file with AI again' })
    retry(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.retry(ctx, id);
    }

    @Delete(':id')
    @RequirePermission(IMPORT_REVIEW)
    @ApiOperation({ summary: 'Discard an import that did not become a record (the file stays in Files)' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.remove(ctx, id);
    }
}
