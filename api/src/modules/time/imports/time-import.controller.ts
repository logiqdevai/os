import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { BaseListQuery, BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { TIME_IMPORT_FIELDS, TimeImportService } from './time-import.service';
import { TimeImportMappingSchema, UploadTimeImportSchema } from './dto/time-import.dto';

const KEY = 'time.imports.manage';
const IMPORT_ID = { name: 'id', description: 'ID of the import job (UUID).' };

@ApiTags('Time · Import')
@ApiBearerAuth()
@Controller('time/imports')
@UseGuards(JwtGuard, PermissionsGuard)
export class TimeImportController {
    constructor(private readonly imports: TimeImportService) { }

    @ApiOperation({
        summary: 'List time import jobs',
        description: 'Returns a page of the organization\'s CSV import jobs, newest first, with who started each one, its `status` (`PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`) and the row counts (`total_rows`, `imported_rows`, `skipped_rows`, `failed_rows`).',
    })
    @Get()
    @RequirePermission(KEY)
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BaseListQuerySchema)) query: BaseListQuery) {
        return this.imports.list(ctx, query);
    }

    @ApiOperation({
        summary: 'List import target fields',
        description: [
            'Returns the fields a CSV column can be mapped to, each with a `key`, a human `label` and whether it is `required`. Use the keys as values in the mapping you save.',
            '',
            '`date` is required, plus a duration: `hours` (e.g. `1.5` or `1:30`), `minutes`, or both `start` and `end` (`HH:mm`). Optional fields: `email` (the member; defaults to you), `project` (code or name), `task` (key such as `WEB-12`), `activity` (activity type name), `description`, `billable` (`yes` / `no`) and `ref` (an external id that keeps a row from being imported twice within the job).',
        ].join('\n'),
    })
    @Get('fields')
    @RequirePermission(KEY)
    fields() {
        return TIME_IMPORT_FIELDS;
    }

    @ApiOperation({
        summary: 'Get a time import job',
        description: 'Returns an import job with the uploaded file name, the header `columns`, up to 5 `sample` data rows, the current column mapping (`mapping.columns`, suggested from the headers on upload), the available target `fields` and any row `errors`. Answers `404` `import_file_missing` when the stored file is no longer available.',
    })
    @ApiParam(IMPORT_ID)
    @Get(':id')
    @RequirePermission(KEY)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.findOne(ctx, id);
    }

    @Post()
    @RequirePermission(KEY, 'time.entries.create_own')
    @ApiOperation({
        summary: 'Upload a time entries CSV',
        description: [
            'Starts an import: send the CSV text in `csv` (a header row plus 1 to 10,000 data rows). The file is stored and a `PENDING` job is created with a column mapping suggested from common header names (for example `Date`, `Hours`, `Project`, `Email`). The response is the job as returned by the get endpoint.',
            '',
            'Next steps: save the mapping (which validates every row), then run the import. Errors: `400` `import_empty` when there is no data row, `400` `import_too_many_rows` above 10,000 rows, `400` `membership_required` for keys without a member identity. Records the `time.import.uploaded` audit event.',
        ].join('\n'),
    })
    upload(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(UploadTimeImportSchema)) dto: z.infer<typeof UploadTimeImportSchema>) {
        return this.imports.upload(ctx, dto);
    }

    @Put(':id/mapping')
    @RequirePermission(KEY, 'time.entries.create_own')
    @ApiOperation({
        summary: 'Map columns and preview a time import',
        description: [
            'Saves which CSV column feeds which field and validates every row without writing anything (a dry run). `columns` maps a header name to a field key; unknown field keys are dropped. A column for `date` is required (`400` `import_date_required`), and a duration through `hours`, `minutes` or `start` + `end` (`400` `import_duration_required`).',
            '',
            'Rows are checked for formats and lookups: members by email (active members only), projects by code or name, tasks by key, activity types by name, `billable` as yes/no, and duplicate `ref` values. The response has `counts` (`total`, `valid`, `errors`, and the valid `minutes`), up to 200 `errors` (`row`, `field`, `message`; row numbers count the header as row 1) and a `preview` of the first 20 planned entries.',
            '',
            'Can be called again to change the mapping while the job is `PENDING`; after a run it answers `409` `import_already_ran`. Time-entry rules (locked periods, daily maximum and so on) are only checked when the import runs.',
        ].join('\n'),
    })
    @ApiParam(IMPORT_ID)
    preview(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(TimeImportMappingSchema)) dto: z.infer<typeof TimeImportMappingSchema>) {
        return this.imports.preview(ctx, id, dto.columns);
    }

    @Post(':id/run')
    @RequirePermission(KEY, 'time.entries.create_own')
    @ApiOperation({
        summary: 'Run a time import',
        description: [
            'Imports the valid rows in the background and returns the job immediately with status `PROCESSING`. Poll the job until it is `COMPLETED` (or `FAILED`).',
            '',
            'Each row is created as you, with source `IMPORTED`, through the same validation, rate snapshots and timesheet rules as a manual entry. Rows for another member (by email) need `time.entries.create_team` for that member and fail otherwise. Rows that fail are counted in `failed_rows` with their message in `errors`; a row whose `ref` was already imported by this job is counted in `skipped_rows`.',
            '',
            'The run uses the job\'s current mapping: the one suggested on upload, or the one you saved with the mapping endpoint, so preview first. A job that already ran answers `409` `import_not_previewed`; a job that another request just started answers `409` `import_running`. When it finishes you get an in-app notification, the `time.import.completed` audit event is recorded and the `time.import.completed` event is emitted.',
        ].join('\n'),
    })
    @ApiParam(IMPORT_ID)
    run(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.imports.run(ctx, id);
    }
}
