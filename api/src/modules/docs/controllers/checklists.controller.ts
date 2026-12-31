import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { DocsChecklistsService } from '../services/checklists.service';
import {
    ChecklistQuery,
    ChecklistQuerySchema,
    CreateChecklistDto,
    ReplaceChecklistItemsDto,
    RunQuery,
    RunQuerySchema,
    SkipRunItemDto,
    StartChecklistRunDto,
    UpdateChecklistDto,
} from '../dto/checklist.dto';

const CHECKLIST_ID = { name: 'id', description: 'ID of the checklist (UUID).' };
const RUN_ID = { name: 'id', description: 'ID of the checklist run (UUID).' };
const ITEM_ID = { name: 'itemId', description: 'ID of the run item (UUID). The ID of the checklist item it was created from is accepted too.' };

@ApiTags('Docs · Checklists')
@ApiBearerAuth()
@Controller('docs')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsChecklistsController {
    constructor(private readonly checklists: DocsChecklistsService) { }

    @Get('checklists')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List checklists',
        description: [
            'Returns a paginated list of checklist definitions (onboarding, offboarding, client onboarding, release, compliance and other kinds), each with its department, role, guide page, number of items and number of open runs.',
            '',
            'Archived checklists are excluded unless `archived=true`. Filter by `kind`, `department_id`, `role_id` and `is_active`; `search` matches names. Sort with `order_by` set to `name` (default), `created_at` or `updated_at`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ChecklistQuerySchema)) query: ChecklistQuery) {
        return this.checklists.findAll(ctx, query);
    }

    @Get('checklists/:id')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get a checklist',
        description: 'Returns a checklist definition with its department, role, guide page and its items in order, including the page to read and the form to fill for each item. Answers `404` `wiki_checklist_not_found` when it does not exist.',
    })
    @ApiParam(CHECKLIST_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.checklists.findOne(ctx, id);
    }

    @Post('checklists')
    @RequirePermission('docs.checklists.manage')
    @ApiOperation({
        summary: 'Create a checklist',
        description: [
            'Creates a checklist definition, optionally with its items in order. The owner defaults to you. Kind `OTHER` needs a `kind_label` (`400` `checklist_kind_label_required`); for other kinds the label is cleared. Items default to required and assigned to the member the run is about.',
            '',
            'Answers `400` `reference_not_found` when a department, team, branch, role, page, form or member does not exist. Records `wiki_checklist.created`, emits `docs.checklist.created` and returns the checklist with its items.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateChecklistDto) {
        return this.checklists.create(ctx, dto);
    }

    @Patch('checklists/:id')
    @RequirePermission('docs.checklists.manage')
    @ApiOperation({
        summary: 'Update a checklist',
        description: 'Updates the settings of a checklist: kind and kind label, name, description, department, role, team, branch, guide page, owner, `auto_assign` and `is_active`. Items are changed with the replace items endpoint. Runs already started are not affected. Answers `400` `reference_not_found` or `checklist_kind_label_required`. Records `wiki_checklist.updated` and emits `docs.checklist.updated`.',
    })
    @ApiParam(CHECKLIST_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateChecklistDto) {
        return this.checklists.update(ctx, id, dto);
    }

    @Put('checklists/:id/items')
    @RequirePermission('docs.checklists.manage')
    @ApiOperation({
        summary: 'Replace checklist items',
        description: [
            'Replaces the item list of a checklist with the items you send, in that order. Include the `id` of each existing item to keep and update it; items without `id` are created, and existing items left out are deleted. New and changed items only apply to runs started afterwards.',
            '',
            '**Errors.** `400` `wiki_checklist_item_mismatch` when an `id` belongs to another checklist; `409` `wiki_checklist_item_in_use` when a removed item is used by an existing run (nothing is changed); `400` `reference_not_found`. Records `wiki_checklist.items_replaced` and returns the checklist.',
        ].join('\n'),
    })
    @ApiParam(CHECKLIST_ID)
    replaceItems(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplaceChecklistItemsDto) {
        return this.checklists.replaceItems(ctx, id, dto.items);
    }

    @Post('checklists/:id/archive')
    @RequirePermission('docs.checklists.manage')
    @ApiOperation({
        summary: 'Archive a checklist',
        description: 'Archives a checklist and deactivates it, so no new runs can be started from it. Existing runs continue. Archived checklists are never purged and can be unarchived. Records `wiki_checklist.archived`.',
    })
    @ApiParam(CHECKLIST_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.checklists.setArchived(ctx, id, true);
    }

    @Post('checklists/:id/unarchive')
    @RequirePermission('docs.checklists.manage')
    @ApiOperation({
        summary: 'Unarchive a checklist',
        description: 'Returns an archived checklist to the list. It stays inactive until you set `is_active: true` with an update. Records `wiki_checklist.unarchived`.',
    })
    @ApiParam(CHECKLIST_ID)
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.checklists.setArchived(ctx, id, false);
    }

    @Post('checklists/:id/runs')
    @RequirePermission('docs.checklists.manage')
    @ApiOperation({
        summary: 'Start a checklist run',
        description: [
            'Starts a run of an active checklist about a member (`subject_membership_id`), a business record (`entity_type` and `entity_id`: a customer, contact, deal, project or contract) or both. Employee onboarding and offboarding runs need a member. Linking a record needs read permission on its type.',
            '',
            "The run starts `IN_PROGRESS` with one item per checklist item. Items with a page to acknowledge add that page to the member's required reading; acknowledging it completes the item. `due_at` defaults to the start time plus the largest item offset.",
            '',
            '**Errors.** `400` `wiki_checklist_inactive`, `wiki_checklist_empty`, `wiki_checklist_run_record_incomplete`, `wiki_checklist_run_subject_required` or `wiki_checklist_run_member_required`; `404` `membership_not_found` or `wiki_checklist_run_record_not_found`; `409` `wiki_checklist_run_open` (with `run_id`) when the record, or the member when there is no record, already has an open run of this checklist. Records `wiki_checklist_run.started` and emits `docs.checklist_run.started`.',
        ].join('\n'),
    })
    @ApiParam(CHECKLIST_ID)
    start(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StartChecklistRunDto) {
        return this.checklists.startRun(ctx, id, dto);
    }

    @Get('runs')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List checklist runs',
        description: [
            'Returns a paginated list of checklist runs with their checklist, member, item count, progress and the `record` they are about. The record `label` is `null` when you cannot read that record type.',
            '',
            'You see the runs you are the member of, started, or have an item assigned in. Holders of `docs.checklists.manage` see every run, unless they pass `mine=true`. Filter by `status`, `checklist_id`, `kind`, `entity_type` and `entity_id` (runs about one record), and `subject_id` (managers only). Sort with `order_by` set to `created_at` (default), `due_at` or `progress_percent`.',
        ].join('\n'),
    })
    runs(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(RunQuerySchema)) query: RunQuery) {
        return this.checklists.findRuns(ctx, query);
    }

    @Get('runs/:id')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get a checklist run',
        description: 'Returns a run with its checklist (and guide page), member, the `record` it is about, and its items in checklist order with their status (`PENDING`, `IN_PROGRESS`, `COMPLETED` or `SKIPPED`), who completed them and when, and the page or form each item points to. `can_manage` tells whether you hold `docs.checklists.manage`. Answers `404` `wiki_checklist_run_not_found` when the run does not exist or you are not involved in it.',
    })
    @ApiParam(RUN_ID)
    run(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.checklists.findRun(ctx, id);
    }

    @Post('runs/:id/items/:itemId/complete')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Complete a run item',
        description: [
            'Marks a run item as completed by you and recalculates the run progress. When every required item is completed or skipped, the run becomes `COMPLETED`, records `wiki_checklist_run.completed` and emits `docs.checklist_run.completed`.',
            '',
            'Checklist managers (`docs.checklists.manage`), the member the run is about, the item assignee and the person who started the run can do this; others get `403` `wiki_checklist_item_not_assignee`. Answers `400` `wiki_checklist_run_closed` for a completed or cancelled run and `404` `wiki_checklist_item_not_found` for an unknown item. Records `wiki_checklist_run.item_completed` and returns the run.',
        ].join('\n'),
    })
    @ApiParam(RUN_ID)
    @ApiParam(ITEM_ID)
    complete(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('itemId', ParseUUIDPipe) itemId: string) {
        return this.checklists.completeItem(ctx, id, itemId);
    }

    @Post('runs/:id/items/:itemId/reopen')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Reopen a run item',
        description: 'Sets a completed or skipped item back to `PENDING` and recalculates progress; a completed run goes back to `IN_PROGRESS` when a required item is open again. Checklist managers (`docs.checklists.manage`), the member the run is about, the item assignee and the person who started the run can do this; others get `403` `wiki_checklist_item_not_assignee`. Answers `400` `wiki_checklist_run_closed` for a cancelled run. Records `wiki_checklist_run.item_reopened` and returns the run.',
    })
    @ApiParam(RUN_ID)
    @ApiParam(ITEM_ID)
    reopenItem(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('itemId', ParseUUIDPipe) itemId: string) {
        return this.checklists.reopenItem(ctx, id, itemId);
    }

    @Post('runs/:id/items/:itemId/skip')
    @RequirePermission('docs.checklists.manage')
    @ApiOperation({
        summary: 'Skip a run item',
        description: 'Marks a run item as skipped with a `reason`. Skipped items count as done for progress and completion, so skipping the last open required item completes the run. Answers `400` `wiki_checklist_run_closed` for a completed or cancelled run and `404` `wiki_checklist_item_not_found` for an unknown item. Records `wiki_checklist_run.item_skipped` and returns the run.',
    })
    @ApiParam(RUN_ID)
    @ApiParam(ITEM_ID)
    skip(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() dto: SkipRunItemDto) {
        return this.checklists.skipItem(ctx, id, itemId, dto.reason);
    }

    @Post('runs/:id/cancel')
    @RequirePermission('docs.checklists.manage')
    @ApiOperation({
        summary: 'Cancel a checklist run',
        description: 'Cancels an open run. Its items keep their state and it no longer counts as open, so a new run of the same checklist can be started for the same member or record. Answers `400` `wiki_checklist_run_closed` when the run is already completed or cancelled. Records `wiki_checklist_run.cancelled`, emits `docs.checklist_run.cancelled` and returns the run.',
    })
    @ApiParam(RUN_ID)
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.checklists.cancelRun(ctx, id);
    }
}
