import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import type { IncomingFile } from '@/modules/files/services/documents.service';
import { MAX_UPLOAD_BYTES } from '@/modules/files/utils/file-policy.utils';
import { TasksService } from '../services/tasks.service';
import { TaskDetailsService } from '../services/task-details.service';
import { TaskRecurrenceService } from '../services/task-recurrence.service';
import { TaskRecurrenceRuleSchema, type TaskRecurrenceRuleInput } from '../utils/task-recurrence.utils';
import {
    AssignTaskDto,
    BulkTaskDto,
    CreateChecklistItemDto,
    CreateCommentDto,
    CreateDependencyDto,
    CreateTaskDto,
    MoveTaskDto,
    UpdateChecklistItemDto,
    UpdateCommentDto,
    UpdateTaskDto,
    WatcherDto,
} from '../dto/create-task.dto';
import { BoardQuery, BoardQuerySchema, TaskLookupQuery, TaskLookupSchema, TaskQuery, TaskQuerySchema, TaskWorkloadQuery, TaskWorkloadSchema } from '../dto/task-query.schema';

/**
 * 06 Tasks. `:id` accepts the task uuid or its identifier (e.g. WEB-142). Static paths are declared before `:id`.
 */
@ApiTags('Tasks')
@ApiBearerAuth()
@Controller('tasks')
@UseGuards(JwtGuard, PermissionsGuard)
export class TasksController {
    constructor(
        private readonly tasks: TasksService,
        private readonly details: TaskDetailsService,
        private readonly recurrence: TaskRecurrenceService,
    ) { }

    @Get()
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'List tasks (mine, assignee, status, label, project, cycle, priority, due filters)' })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskQuerySchema)) query: TaskQuery) {
        return this.tasks.findAll(ctx, query);
    }

    @Get('lookup')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Task picker for other modules (identifier, title, project)' })
    lookup(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskLookupSchema)) query: TaskLookupQuery) {
        return this.tasks.lookup(ctx, query);
    }

    @Get('people')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Active members for assignee pickers' })
    people(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskLookupSchema)) query: TaskLookupQuery) {
        return this.tasks.people(ctx, query.search);
    }

    @Get('board')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Kanban board of a team: workflow statuses + tasks ordered by rank' })
    board(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(BoardQuerySchema)) query: BoardQuery) {
        return this.tasks.board(ctx, query);
    }

    @Get('workload')
    @RequirePermission('tasks.workload.read')
    @ApiOperation({ summary: 'Open task distribution per person' })
    workload(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TaskWorkloadSchema)) query: TaskWorkloadQuery) {
        return this.tasks.workload(ctx, query);
    }

    @Post()
    @RequirePermission('tasks.tasks.create')
    @ApiOperation({ summary: 'Create a task (identifier is allocated atomically)' })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTaskDto) {
        return this.tasks.create(ctx, dto);
    }

    @Post('bulk')
    @RequirePermission('tasks.bulk.execute')
    @ApiOperation({ summary: 'Bulk update, label, archive or delete (move to the trash) tasks (each task is still checked)' })
    bulk(@CurrentOrg() ctx: OrgContext, @Body() dto: BulkTaskDto) {
        return this.tasks.bulk(ctx, dto);
    }

    @Get(':id')
    @RequirePermission('tasks.tasks.read')
    @ApiParam({ name: 'id', description: 'Task uuid or identifier (WEB-142)' })
    @ApiOperation({ summary: 'Get a task with sub-tasks, checklist, links and watchers' })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.findOne(ctx, id);
    }

    @Patch(':id')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Update a task (status follows the workflow transitions)' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: UpdateTaskDto) {
        return this.tasks.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequirePermission('tasks.tasks.delete')
    @ApiOperation({ summary: 'Move a task to the Tasks trash (restore or delete permanently through /trash)' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.remove(ctx, id);
    }

    @Post(':id/archive')
    @RequirePermission('tasks.tasks.archive')
    @ApiOperation({ summary: 'Archive a task' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.archive(ctx, id);
    }

    @Post(':id/restore')
    @RequirePermission('tasks.tasks.archive')
    @ApiOperation({ summary: 'Restore an archived task' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.archive(ctx, id, true);
    }

    // --- Repeat (06 §3 recurring tasks; schedule hosted by 20 Automation Engine) ---

    @Get(':id/recurrence')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Repeat rule of a task (or of its original when it is a copy), next due days and last run' })
    getRecurrence(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.recurrence.get(ctx, id);
    }

    @Put(':id/recurrence')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Set or replace the repeat rule (daily / weekly on days / monthly, every N, optional end). Also needs tasks.tasks.create' })
    @ApiBody({ schema: z.toJSONSchema(TaskRecurrenceRuleSchema, { io: 'input', target: 'openapi-3.0' }) as Record<string, any> })
    setRecurrence(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() body: TaskRecurrenceRuleInput) {
        return this.recurrence.set(ctx, id, body);
    }

    @Delete(':id/recurrence')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Stop repeating a task (copies already created stay)' })
    stopRecurrence(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.recurrence.stop(ctx, id);
    }

    @Post(':id/assign')
    @RequirePermission('tasks.tasks.assign')
    @ApiOperation({ summary: 'Assign or unassign a task' })
    assign(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: AssignTaskDto) {
        return this.tasks.assign(ctx, id, dto);
    }

    @Post(':id/move')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Board drag & drop: change column and/or position' })
    move(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: MoveTaskDto) {
        return this.tasks.move(ctx, id, dto);
    }

    @Get(':id/activity')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Status history and audit trail of a task' })
    activity(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.tasks.activity(ctx, id);
    }

    // --- Comments ---

    @Get(':id/comments')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Comments (internal ones need tasks.comments.internal.read)' })
    comments(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.details.listComments(ctx, id);
    }

    @Post(':id/comments')
    @RequireAnyPermission('tasks.tasks.update', 'tasks.tasks.create')
    @ApiOperation({ summary: 'Comment on a task (mentions notify members)' })
    comment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: CreateCommentDto) {
        return this.details.createComment(ctx, id, dto);
    }

    @Patch(':id/comments/:commentId')
    @RequireAnyPermission('tasks.tasks.update', 'tasks.tasks.create')
    @ApiOperation({ summary: 'Edit your comment' })
    editComment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('commentId', ParseUUIDPipe) commentId: string, @Body() dto: UpdateCommentDto) {
        return this.details.updateComment(ctx, id, commentId, dto);
    }

    @Delete(':id/comments/:commentId')
    @RequireAnyPermission('tasks.tasks.update', 'tasks.tasks.create')
    @ApiOperation({ summary: 'Delete a comment (author, or tasks.tasks.delete)' })
    deleteComment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('commentId', ParseUUIDPipe) commentId: string) {
        return this.details.deleteComment(ctx, id, commentId);
    }

    // --- Checklist ---

    @Post(':id/checklist')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Add a checklist item' })
    addChecklist(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: CreateChecklistItemDto) {
        return this.details.addChecklistItem(ctx, id, dto);
    }

    @Patch(':id/checklist/:itemId')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Tick, rename or reorder a checklist item' })
    updateChecklist(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() dto: UpdateChecklistItemDto) {
        return this.details.updateChecklistItem(ctx, id, itemId, dto);
    }

    @Delete(':id/checklist/:itemId')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Remove a checklist item' })
    deleteChecklist(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('itemId', ParseUUIDPipe) itemId: string) {
        return this.details.deleteChecklistItem(ctx, id, itemId);
    }

    // --- Dependencies ---

    @Post(':id/dependencies')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Link tasks: blocks / related / duplicate of' })
    addDependency(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: CreateDependencyDto) {
        return this.details.addDependency(ctx, id, dto);
    }

    @Delete(':id/dependencies/:dependencyId')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Remove a task link' })
    removeDependency(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('dependencyId', ParseUUIDPipe) dependencyId: string) {
        return this.details.removeDependency(ctx, id, dependencyId);
    }

    // --- Watchers ---

    @Post(':id/watchers')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Watch a task (adding someone else needs tasks.tasks.update)' })
    watch(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Body() dto: WatcherDto) {
        return this.details.watch(ctx, id, dto.membership_id);
    }

    @Delete(':id/watchers')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Stop watching a task' })
    unwatch(@CurrentOrg() ctx: OrgContext, @Param('id') id: string) {
        return this.details.unwatch(ctx, id);
    }

    @Delete(':id/watchers/:membershipId')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Remove a watcher' })
    removeWatcher(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('membershipId', ParseUUIDPipe) membershipId: string) {
        return this.details.unwatch(ctx, id, membershipId);
    }

    // --- Attachments ---

    @Post(':id/attachments')
    @RequirePermission('tasks.tasks.update')
    @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
    @ApiConsumes('multipart/form-data')
    @ApiBody({ schema: { type: 'object', required: ['file'], properties: { file: { type: 'string', format: 'binary' } } } })
    @ApiOperation({ summary: 'Upload a file to the task (multipart field "file"); stored as a Document linked to the task' })
    addAttachment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @UploadedFile() file: IncomingFile) {
        // Multer decodes header values as latin1; restore UTF-8 file names.
        if (file?.originalname) file.originalname = Buffer.from(file.originalname, 'latin1').toString('utf8');
        return this.details.addAttachment(ctx, id, file);
    }

    @Get(':id/attachments/:attachmentId/url')
    @RequirePermission('tasks.tasks.read')
    @ApiOperation({ summary: 'Short-lived signed URL of an attachment (inline for previews, attachment for downloads)' })
    attachmentUrl(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('attachmentId', ParseUUIDPipe) attachmentId: string, @Query('disposition') disposition?: string) {
        return this.details.attachmentUrl(ctx, id, attachmentId, disposition === 'inline' ? 'inline' : 'attachment');
    }

    @Delete(':id/attachments/:attachmentId')
    @RequirePermission('tasks.tasks.update')
    @ApiOperation({ summary: 'Remove an attachment' })
    removeAttachment(@CurrentOrg() ctx: OrgContext, @Param('id') id: string, @Param('attachmentId', ParseUUIDPipe) attachmentId: string) {
        return this.details.removeAttachment(ctx, id, attachmentId);
    }
}
