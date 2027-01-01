import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { BaseListQuery, BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';
import { P } from '../common/people.utils';
import { EmployeeImportService } from './employee-import.service';
import { UploadEmployeeImportDto, EmployeeImportMappingDto } from './dto/employee-import.dto';

const uuid = new ParseUUIDPipe();
const IMPORT_ID = { name: 'id', description: 'ID of the import job (UUID).' };

@ApiTags('People · Import')
@ApiBearerAuth()
@Controller('people/imports')
@UseGuards(JwtGuard, PermissionsGuard)
export class EmployeeImportController {
    constructor(private readonly imports: EmployeeImportService) { }

    @ApiOperation({
        summary: 'List employee imports',
        description: 'Returns a paginated list of the organization\'s employee CSV import jobs, newest first, with file name, `status` (`PENDING`, `PREVIEW`, `IMPORTING`, `COMPLETED` or `FAILED`), row counters (total, created, updated, skipped, with errors), the saved mapping and the timestamps.',
    })
    @Get()
    @RequirePermission(P.import)
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BaseListQuerySchema)) query: BaseListQuery) {
        return this.imports.list(ctx, query);
    }

    @ApiOperation({
        summary: 'List importable fields',
        description: 'Returns the employee fields a CSV column can be mapped to, each with `key`, `label` and `required`. Only `email` (work email) is required. `department` and `branch` are matched by name, `manager_email` by an existing employee\'s email or another row in the same file, and enum fields (employment type and status, work location) accept values like `full time` or `FULL_TIME`.',
    })
    @Get('fields')
    @RequirePermission(P.import)
    fields() {
        return this.imports.fields();
    }

    @ApiOperation({
        summary: 'Get an employee import',
        description: 'Returns an import job with its status, counters, mapping and `errors`, plus the CSV `columns` (header row), a `sample` of the first five data rows and the importable `fields`. Poll it while an import runs. Errors: `404` `import_not_found`, or `import_file_missing` when the stored file is no longer available.',
    })
    @ApiParam(IMPORT_ID)
    @Get(':id')
    @RequirePermission(P.import)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.imports.findOne(ctx, id);
    }

    @Post()
    @RequirePermission(P.import, P.create)
    @ApiOperation({
        summary: 'Upload an employee CSV',
        description: [
            'First step of an employee import. Stores the CSV and creates an import job in `PENDING` status with a mapping suggested from common header names (for example `E-mail` → `email`, `Reports to` → `manager_email`). Nothing is imported yet.',
            '',
            'Returns the job like Get an employee import, with columns, sample rows and the suggested mapping. Records an audit event.',
            '',
            '**Errors.** `400` `import_too_large` (over 5 MB), `import_empty` (no data row) or `import_too_many_rows` (over 5,000 rows).',
        ].join('\n'),
    })
    upload(@CurrentOrg() ctx: OrgContext, @Body() dto: UploadEmployeeImportDto) {
        return this.imports.upload(ctx, dto);
    }

    @Put(':id/mapping')
    @RequirePermission(P.import, P.create)
    @ApiParam(IMPORT_ID)
    @ApiOperation({
        summary: 'Map and preview an employee import',
        description: [
            'Saves the column mapping and validates every row as a dry run; no employee is written. The job moves to `PREVIEW`, which is required before running. You can call it again to change the mapping.',
            '',
            'Each row is planned as `create`, `update` (existing employee and `update_existing: true`) or `skip` (existing employee otherwise). Validation covers email format and duplicates, names for new employees, department, branch and manager lookups, enum values, `hire_date` format and weekly hours (0–80).',
            '',
            'Returns `counts` (create, update, skip, rows with errors, total), the first 200 `errors` (row, field, message) and a `preview` of the first 20 planned rows.',
            '',
            '**Errors.** `400` `import_email_required` when no column maps to `email`; `403` `permission_denied` for `update_existing` without `employees.employees.update`; `409` `import_already_ran`.',
        ].join('\n'),
    })
    preview(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: EmployeeImportMappingDto) {
        return this.imports.preview(ctx, id, dto);
    }

    @Post(':id/run')
    @RequirePermission(P.import, P.create)
    @ApiParam(IMPORT_ID)
    @ApiOperation({
        summary: 'Run an employee import',
        description: [
            'Starts a previewed import in the background and returns the job in `IMPORTING` status right away; poll Get an employee import until it is `COMPLETED` or `FAILED`.',
            '',
            'Rows are validated again; rows with errors and skipped rows are left out. New employees are created as invited members (send their invitations separately) with an employee number, and existing ones are updated, with the same rules, audit events and published events as creating or updating an employee by hand. Managers are linked in a second pass, so a manager may appear later in the same file. Per-row failures are added to `errors`.',
            '',
            'Records audit events for the start and the result and, on completion, publishes `employees.import.completed` (which notifies you). Errors: `409` `import_not_previewed` or `import_running`.',
        ].join('\n'),
    })
    run(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.imports.run(ctx, id);
    }
}
