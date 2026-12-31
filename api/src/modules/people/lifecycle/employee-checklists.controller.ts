import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProperty, ApiPropertyOptional, ApiQuery, ApiTags } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { P } from '../common/people.utils';
import { EmployeeChecklistsService } from './employee-checklists.service';

export class StartEmployeeChecklistDto {
    @ApiProperty({ description: 'Onboarding or offboarding checklist to start (from List startable checklists).' }) @IsUUID() checklist_id: string;
    @ApiPropertyOptional({ description: 'Deadline for the whole run (ISO 8601 date or date-time).', example: '2026-03-31' }) @IsOptional() @IsDateString() due_at?: string;
}

const uuid = new ParseUUIDPipe();
const EMPLOYEE_ID = { name: 'id', description: 'ID of the employee (UUID).' };
const RUN_ID = { name: 'runId', description: 'ID of the checklist run (UUID).' };
const ITEM_ID = { name: 'itemId', description: 'ID of the checklist item within the run (UUID).' };

@ApiTags('People · Onboarding & offboarding')
@ApiBearerAuth()
@Controller('people')
@UseGuards(JwtGuard, PermissionsGuard)
export class EmployeeChecklistsController {
    constructor(private readonly checklists: EmployeeChecklistsService) { }

    @Get('checklists')
    @RequireAnyPermission(P.update, P.offboard)
    @ApiQuery({ name: 'kind', required: false, description: 'Which checklists to return. Defaults to `ONBOARDING`.', schema: { type: 'string', enum: ['ONBOARDING', 'OFFBOARDING'] } })
    @ApiOperation({
        summary: 'List startable checklists',
        description: 'Returns the active onboarding or offboarding checklists (defined in Business Docs) that have at least one item, sorted by name. Each includes its department, role and branch filters, whether it starts automatically (`auto_assign`) and the item count. Use the `id` to start a run for an employee. Answers `400` `invalid_kind` for any `kind` other than `ONBOARDING` or `OFFBOARDING`.',
    })
    available(@CurrentOrg() ctx: OrgContext, @Query('kind') kind: string) {
        return this.checklists.available(ctx, EmployeeChecklistsService.assertKind(kind ?? 'ONBOARDING'));
    }

    @Get('employees/:id/checklist-runs')
    @RequireAnyPermission(P.read, P.directoryRead)
    @ApiParam(EMPLOYEE_ID)
    @ApiOperation({
        summary: "List an employee's checklist runs",
        description: [
            'Returns the onboarding and offboarding checklist runs of an employee, newest first, with `status`, how they were triggered, `progress_percent`, dates and the checklist.',
            '',
            'Each run lists its items in checklist order with `due_on` (run start plus the item\'s offset), `overdue` and `can_complete` (true when you manage checklists, are the employee, or are the item\'s assignee), plus `done_count`, `total_count` and `overdue_count`.',
            '',
            'You can read your own runs; other people\'s need `employees.employees.read` with the employee in scope. Otherwise the API answers `404` `employee_not_found`.',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string) {
        return this.checklists.list(ctx, id);
    }

    @Post('employees/:id/checklist-runs')
    @RequireAnyPermission(P.update, P.offboard)
    @ApiParam(EMPLOYEE_ID)
    @ApiOperation({
        summary: 'Start a checklist for an employee',
        description: [
            'Starts a run of an onboarding or offboarding checklist for an employee, with an optional overall deadline. Onboarding checklists need `employees.employees.update` and offboarding checklists `employees.employees.offboard`, with the employee in that permission\'s scope.',
            '',
            'Checklists marked to start automatically also start on their own when an employee is created in `ONBOARDING` or when offboarding starts; use this endpoint for any other checklist.',
            '',
            'Records an audit event and publishes `employees.onboarding.checklist_started` or `employees.offboarding.checklist_started`. Returns the new run. Errors: `403` `permission_denied`; `404` `wiki_checklist_not_found` or `employee_not_found`.',
        ].join('\n'),
    })
    start(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Body() dto: StartEmployeeChecklistDto) {
        return this.checklists.start(ctx, id, dto);
    }

    @Post('employees/:id/checklist-runs/:runId/items/:itemId/complete')
    @RequireAnyPermission(P.read, P.directoryRead)
    @ApiParam(EMPLOYEE_ID)
    @ApiParam(RUN_ID)
    @ApiParam(ITEM_ID)
    @ApiOperation({
        summary: 'Complete a checklist item',
        description: 'Marks an item of an employee\'s checklist run as completed and returns the updated run with its progress. Allowed for people who manage checklists (`docs.checklists.manage`), the employee the run is about, and the item\'s assignee. Answers `404` `wiki_checklist_run_not_found` when the run does not belong to the employee.',
    })
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Param('runId', uuid) runId: string, @Param('itemId', uuid) itemId: string) {
        return this.checklists.setItem(ctx, id, runId, itemId, true);
    }

    @ApiOperation({
        summary: 'Reopen a checklist item',
        description: 'Sets a completed item of an employee\'s checklist run back to open and returns the updated run with its progress. Same access rules as completing an item. Answers `404` `wiki_checklist_run_not_found` when the run does not belong to the employee.',
    })
    @ApiParam(EMPLOYEE_ID)
    @ApiParam(RUN_ID)
    @ApiParam(ITEM_ID)
    @Post('employees/:id/checklist-runs/:runId/items/:itemId/reopen')
    @RequireAnyPermission(P.read, P.directoryRead)
    reopen(@CurrentOrg() ctx: OrgContext, @Param('id', uuid) id: string, @Param('runId', uuid) runId: string, @Param('itemId', uuid) itemId: string) {
        return this.checklists.setItem(ctx, id, runId, itemId, false);
    }
}
