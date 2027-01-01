import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ScheduledJobStatus } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { JobsService } from './jobs.service';
import { CreateJobDto, JobQuery, JobQuerySchema, JobRunQuery, JobRunQuerySchema, PreviewScheduleDto, UpdateJobDto } from './dto/job.dto';

const JOB_ID = { name: 'id', description: 'ID of the scheduled job (UUID).' };

@ApiTags('Automation · Scheduled jobs')
@ApiBearerAuth()
@Controller('automation/jobs')
@UseGuards(JwtGuard, PermissionsGuard)
export class JobsController {
    constructor(private readonly jobs: JobsService) { }

    @ApiOperation({
        summary: 'List scheduled jobs',
        description: [
            'Returns a page of the organization\'s scheduled jobs: jobs created by modules (reminders, cleanups, syncs), jobs that run the schedule of a scheduled workflow, and jobs created through this API. Sorted by `name` by default; `order_by` accepts `name`, `next_run_at`, `last_run_at` and `created_at`.',
            '',
            'Filter by `status`, `module` and `kind`; `search` matches the name or the key. Each job includes its schedule, `next_run_at`, the outcome of its last run, run and failure counters, its `branch` and the `rule` (workflow) that owns it, if any.',
            '',
            "**Visibility.** With `automation.jobs.read` at branch scope you see jobs without a branch plus jobs of your branches.",
        ].join('\n'),
    })
    @Get()
    @RequirePermission('automation.jobs.read')
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(JobQuerySchema)) query: JobQuery) {
        return this.jobs.findAll(ctx, query);
    }

    @Get('handlers')
    @RequirePermission('automation.jobs.read')
    @ApiOperation({
        summary: 'List job handlers',
        description: 'Returns every registered job handler with its `key`, `module`, `name`, `description` and `user_creatable` flag. Only handlers with `user_creatable: true` can be used in `handler` when you create or update a job; the others are run by their modules.',
    })
    handlers() {
        return this.jobs.handlerList();
    }

    @Post('preview')
    @RequirePermission('automation.jobs.read')
    @ApiOperation({
        summary: 'Preview a schedule',
        description: [
            'Validates a schedule and returns `next_runs`: the next five execution times (ISO 8601, UTC). Nothing is saved. Use it to check a cron expression and time zone before you create a job.',
            '',
            '**Errors.** `400` `cron_required` or `cron_invalid` for a missing or invalid cron expression or time zone, `400` `interval_too_short` for intervals under 30 seconds, `400` `run_at_past` when a one-off run time is not in the future.',
        ].join('\n'),
    })
    preview(@Body() dto: PreviewScheduleDto) {
        return this.jobs.preview(dto);
    }

    @ApiOperation({
        summary: 'Schedule a job',
        description: [
            'Creates a scheduled job and arms it right away. Choose a `kind`: `CRON` needs `cron_expression` (evaluated in `timezone`, default `UTC`), `INTERVAL` needs `interval_seconds` (at least 30), `ONCE` needs a future `run_at`. A one-off job moves to `COMPLETED` after its run.',
            '',
            'The `handler` must be a registered handler that allows user-created jobs (see the job handlers list); its module becomes the job\'s module. `payload` is passed to the handler on every run. Failed runs are retried up to `max_retries` times with exponential backoff starting at `retry_backoff_seconds` (capped at 6 hours). Without `allow_overlap`, a run that starts while the previous one is still running is recorded as `SKIPPED`.',
            '',
            '**Errors.** `400` `handler_not_allowed`; the schedule errors of the preview endpoint; `404` `branch_not_found`; `409` `job_key_taken` when the `key` is already used.',
            '',
            'Records an audit event and publishes `automation.job.created`.',
        ].join('\n'),
    })
    @Post()
    @RequirePermission('automation.jobs.manage')
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateJobDto) {
        return this.jobs.create(ctx, dto);
    }

    @ApiOperation({
        summary: 'Get a scheduled job',
        description: 'Returns one scheduled job with its schedule, counters, last run outcome, owning workflow and branch, plus `handler_info` (the handler\'s description, or `null` when the handler is no longer registered). Answers `404` `job_not_found` when the job does not exist or is outside your branch scope.',
    })
    @ApiParam(JOB_ID)
    @Get(':id')
    @RequirePermission('automation.jobs.read')
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.jobs.findOne(ctx, id);
    }

    @ApiOperation({
        summary: "List a job's runs",
        description: 'Returns a page of the job\'s runs, newest first. Each run has its `status`, `scheduled_for`, start and finish times, `duration_ms`, `attempt` of `max_attempts`, the handler `input` and `output`, `error_code` and `error_message`, `next_retry_at` for a failed run that will be retried, and `triggered_by` when a member started it manually. Filter by `status`.',
    })
    @ApiParam(JOB_ID)
    @Get(':id/runs')
    @RequirePermission('automation.jobs.read')
    runs(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(JobRunQuerySchema)) query: JobRunQuery) {
        return this.jobs.runs(ctx, id, query);
    }

    @ApiOperation({
        summary: 'Update a scheduled job',
        description: [
            'Changes a job\'s name, handler, payload, schedule or retry settings; omitted fields keep their value. The `key` never changes. The new schedule is validated like on create and the job is re-armed immediately.',
            '',
            '**Errors.** `409` `job_owned_by_rule` for a job that runs a workflow schedule (change the workflow trigger instead); `400` `handler_not_allowed` when switching to a handler that does not allow user-created jobs. Records an audit event with the previous schedule.',
        ].join('\n'),
    })
    @ApiParam(JOB_ID)
    @Patch(':id')
    @RequirePermission('automation.jobs.manage')
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateJobDto) {
        return this.jobs.update(ctx, id, dto);
    }

    @ApiOperation({
        summary: 'Pause a scheduled job',
        description: 'Sets the job to `PAUSED`: it stops running on its schedule until resumed. You can still run it manually. Answers `409` `job_owned_by_rule` for a job that belongs to a workflow (disable the workflow instead). Records an audit event and returns the updated job.',
    })
    @ApiParam(JOB_ID)
    @Post(':id/pause')
    @RequirePermission('automation.jobs.manage')
    pause(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.jobs.setStatus(ctx, id, ScheduledJobStatus.PAUSED);
    }

    @ApiOperation({
        summary: 'Resume a scheduled job',
        description: 'Sets the job back to `ACTIVE`, resets its consecutive failure counter and re-arms the schedule. Answers `409` `job_owned_by_rule` for a job that belongs to a workflow (enable the workflow instead). Records an audit event and returns the updated job.',
    })
    @ApiParam(JOB_ID)
    @Post(':id/resume')
    @RequirePermission('automation.jobs.manage')
    resume(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.jobs.setStatus(ctx, id, ScheduledJobStatus.ACTIVE);
    }

    @ApiOperation({
        summary: 'Run a job now',
        description: [
            'Runs the job immediately, whatever its status, and waits for the handler to finish. Returns the job run with its `status`, `output` or error. You are recorded as `triggered_by`.',
            '',
            'When the previous run still holds the lock and the job does not allow overlap, the run is recorded as `SKIPPED` with `error_code: overlap`. A failed manual run is retried with backoff like a scheduled one. Records an audit event.',
        ].join('\n'),
    })
    @ApiParam(JOB_ID)
    @Post(':id/run-now')
    @RequirePermission('automation.jobs.manage')
    runNow(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.jobs.runNow(ctx, id);
    }

    @ApiOperation({
        summary: 'Delete a scheduled job',
        description: 'Stops and permanently deletes the job together with its run history. Answers `409` `job_owned_by_rule` for a job that belongs to a workflow (delete or change the workflow instead). Records an audit event and returns `{ success: true }`.',
    })
    @ApiParam(JOB_ID)
    @Delete(':id')
    @RequirePermission('automation.jobs.manage')
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.jobs.remove(ctx, id);
    }
}
