import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { ZBody } from '@/modules/finance-shared/zod-body.pipe';
import { sendCsv } from '../common/send-csv';
import { CrmImportsService } from './imports.service';
import { ImportEntitySchema, ImportFieldsQuerySchema, ImportMappingInput, ImportMappingSchema, ImportQuery, ImportQuerySchema } from './dto/import.dto';

const KEY = 'crm.records.import';
const UploadBodySchema = z.object({ entity_type: ImportEntitySchema });

/**
 * 02 §22 — CSV import wizard (mockup `imports`). Every endpoint needs `crm.records.import` (sensitive); the service
 * also requires the record type's create key (and update key when matching rows are updated).
 */
@ApiTags('CRM · Import')
@ApiBearerAuth()
@Controller('crm/imports')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmImportsController {
    constructor(private readonly imports: CrmImportsService) { }

    @Get()
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'List imports',
        description: "Returns the organization's import jobs, newest first, with record type, file name, status, row counts and who started them. Filter by `entity_type` and `status`.",
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ImportQuerySchema)) query: ImportQuery) {
        return this.imports.findAll(ctx, query);
    }

    @Get('fields')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'List import fields',
        description: 'Returns the fields a CSV column can be mapped to for one record type, built-in fields first and then active custom fields (`cf:<key>`), each with label, `required` and kind, plus the `match_keys` available for duplicate handling. Money fields are left out without `crm.financials.read`.',
    })
    fields(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ImportFieldsQuerySchema)) q: { entity_type: z.infer<typeof ImportEntitySchema> }) {
        return this.imports.fields(ctx, q.entity_type);
    }

    @Get('mappings')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'List saved mappings',
        description: 'Returns the column mappings saved for one record type, sorted by name, each with its field mapping and duplicate strategy. Mappings are saved with `save_as` when setting the mapping of an import.',
    })
    mappings(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ImportFieldsQuerySchema)) q: { entity_type: z.infer<typeof ImportEntitySchema> }) {
        return this.imports.savedMappings(ctx, q.entity_type);
    }

    @Delete('mappings/:id')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Delete a saved mapping',
        description: 'Permanently deletes a saved column mapping and returns `{ success: true }`. Imports that used it are not affected. Answers `404` `mapping_not_found`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the saved mapping (UUID).' })
    deleteMapping(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.deleteMapping(ctx, id);
    }

    @Post()
    @RequirePermission(KEY)
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        description: 'Multipart form with the CSV file and the record type to import.',
        schema: {
            type: 'object',
            required: ['file', 'entity_type'],
            properties: {
                file: { type: 'string', format: 'binary', description: 'UTF-8 CSV file (`.csv` or `.txt`) with a header row, up to 5 MB and 10,000 data rows. Headers must be unique.' },
                entity_type: { type: 'string', enum: ['CRM_COMPANY', 'CRM_CONTACT', 'CRM_LEAD', 'CRM_DEAL'], description: 'Record type the rows become.' },
            },
        },
    })
    @ApiOperation({
        summary: 'Upload a CSV file',
        description: [
            'Starts an import: uploads a CSV file and creates an import job in status `PENDING`. Nothing is written to the CRM yet. The flow is upload, set the mapping, preview, then start.',
            '',
            'The response is the job with the file headers, the first five rows, a suggested mapping (columns whose header matches a field label, key or alias), a default duplicate strategy (`skip`) and the available target fields. You need the create permission of the record type (for example `crm.contacts.create`). Records a `crm.records.import_uploaded` audit event.',
            '',
            '**Errors.** `400` with code `file_required`, `file_too_large`, `file_type`, `file_empty`, `duplicate_headers` or `too_many_rows`; `403` `permission_denied`.',
        ].join('\n'),
    })
    upload(@CurrentOrg() ctx: OrgContext, @UploadedFile() file: { buffer: Buffer; originalname: string; size: number } | undefined, @Body(ZBody(UploadBodySchema)) body: z.infer<typeof UploadBodySchema>) {
        if (file?.originalname) file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
        return this.imports.upload(ctx, body.entity_type, file);
    }

    @Get(':id')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Get an import',
        description: [
            'Returns one import job. Poll it while `status` is `IMPORTING` to follow `processed_rows` against `total_rows`; counters are saved every 25 rows. Statuses: `PENDING`, `VALIDATING`, `PREVIEW`, `IMPORTING`, `COMPLETED`, `FAILED`, `ROLLED_BACK`.',
            '',
            'While the job is `PENDING` or `PREVIEW` the response also includes the file headers and sample rows (`file`) and the target fields (`target`); in `PREVIEW` it includes `preview_summary` and `preview_rows`. After a run it includes `imported_rows`, `updated_rows`, `skipped_rows`, `error_rows`, `created_count` and up to 50 failed rows in `error_sample`. Answers `404` `import_not_found`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the import job (UUID).' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.findOne(ctx, id);
    }

    @Put(':id/mapping')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Set the import mapping',
        description: [
            'Maps CSV columns to fields and sets how matching rows are handled. Moves the job back to `PENDING` and clears an earlier preview, so run the preview again. Pass `save_as` to keep the mapping for later imports. Records a `crm.records.import_mapped` audit event.',
            '',
            'The required field of the record type must be mapped (`name`; for contacts `first_name` or `full_name`). Mode `update` also needs the update permission of the type.',
            '',
            '**Errors.** `409` `import_locked` once the import ran; `400` `mapping_unknown_field`, `mapping_duplicate`, `mapping_required` or `mapping_match_key`; `403` `permission_denied`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the import job (UUID).' })
    setMapping(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(ZBody(ImportMappingSchema)) dto: ImportMappingInput) {
        return this.imports.setMapping(ctx, id, dto);
    }

    @Post(':id/preview')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Preview an import',
        description: [
            'Validates every row against the mapping and duplicate strategy without writing anything, and moves the job to `PREVIEW`. Each row is planned as `create`, `update`, `skip` or `error`; duplicates within the file are detected too.',
            '',
            'Returns `{ summary, rows, total_rows }` where `summary` counts each plan and `rows` holds the first 100 row results (row number, plan, label, message, matched record ID). Lookup values are resolved by name: owners by member email, companies, lead sources, lifecycle stages, lead statuses, pipelines and stages by name.',
            '',
            '**Errors.** `400` `mapping_required` when no columns are mapped; `409` `import_locked` once the import ran.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the import job (UUID).' })
    preview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.preview(ctx, id);
    }

    @Post(':id/start')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Start an import',
        description: [
            'Runs a previewed import in the background and returns the job in status `IMPORTING`. Poll the job for progress; it ends as `COMPLETED` or `FAILED`. Each row is created or updated with its custom fields in its own transaction, so a failing row does not stop the others. New leads also go through lead assignment rules.',
            '',
            'Records `crm.records.import_started` and, when done, `crm.records.imported` audit events (counts only), and publishes `crm.records.imported`.',
            '',
            '**Errors.** `409` `import_not_ready` when the preview has not run or the import already ran; `409` `import_running` when it was started concurrently; `403` `permission_denied`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the import job (UUID).' })
    start(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.start(ctx, id);
    }

    @Get(':id/errors.csv')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Download import errors as CSV',
        description: 'Returns the rows that failed (up to 1,000) as a CSV download with the columns `row`, `record` and `error`, so they can be fixed and imported again. The file name is in `Content-Disposition` and the row count in `X-Record-Count`.',
    })
    @ApiParam({ name: 'id', description: 'ID of the import job (UUID).' })
    @ApiProduces('text/csv')
    async errors(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
        sendCsv(res, await this.imports.errorsCsv(ctx, id));
    }

    @Post(':id/rollback')
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Roll back an import',
        description: [
            'Permanently deletes the records this import created, with their tags, notes and custom field values, and moves the job to `ROLLED_BACK`. Records it updated are not reverted. Companies that have deals by then are kept. This cannot be undone.',
            '',
            'Returns `{ deleted, kept }`. Records a `crm.records.import_rolled_back` audit event and publishes the event of the same name. Answers `409` `import_not_finished` unless the import is `COMPLETED` or `FAILED`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the import job (UUID).' })
    rollback(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.rollback(ctx, id);
    }
}
