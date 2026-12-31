import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { RunsService } from './runs.service';
import { ApprovalQuery, ApprovalQuerySchema, DecideApprovalDto, EventQuery, EventQuerySchema, PublishEventDto, RunQuery, RunQuerySchema } from './dto/run.dto';

class RetryRunDto {
    @ApiPropertyOptional({ minimum: 0, description: 'Step index to replay from. Steps at or after this index run again even if they succeeded. Omit to rerun only the steps that did not succeed.' })
    @IsOptional() @IsInt() @Min(0)
    from_step?: number;
}

const RUN_ID = { name: 'id', description: 'ID of the workflow run (UUID).' };
const EVENT_ID = { name: 'id', description: 'ID of the event on the event bus (UUID).' };

@ApiTags('Automation · Runs & events')
@ApiBearerAuth()
@Controller('automation')
@UseGuards(JwtGuard, PermissionsGuard)
export class RunsController {
    constructor(private readonly runs: RunsService) { }

    @Get('runs')
    @RequirePermission('automation.runs.read')
    @ApiOperation({
        summary: 'List workflow runs',
        description: [
            'Returns a page of workflow runs, newest first by default (`order_by` accepts `created_at`, `duration_ms` and `status`). Each run has its workflow, `mode`, `status`, trigger, record, attempt counters, timing, error and step count; inputs and outputs are only on the run detail.',
            '',
            'Filter by `status` (comma-separated list), `mode`, `rule_id`, `trigger_key`, `entity_id` and a `from` / `to` creation date range; `search` matches the workflow name, trigger key and error message.',
            '',
            '**Visibility.** With `automation.runs.read` below organization scope you see runs of organization-wide workflows and of workflows scoped to your branches, teams or projects.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(RunQuerySchema)) query: RunQuery) {
        return this.runs.findAll(ctx, query);
    }

    @Get('runs/:id')
    @ApiParam(RUN_ID)
    @RequirePermission('automation.runs.read')
    @ApiOperation({
        summary: 'Get a workflow run',
        description: [
            'Returns one run with every step in order: status, input and output, the waiter of a wait step, the approval of an approval step and the webhook deliveries it made. Also includes the `graph` the run executed (its version, or the tested draft), the actor, the run-as service account, the parent run and up to 20 child runs.',
            '',
            'Values under keys that look like secrets (`password`, `secret`, `token`, `api_key`, `authorization`, `credential`) are masked in inputs and outputs. Answers `404` `run_not_found` when the run does not exist or is outside your scope.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.runs.findOne(ctx, id);
    }

    @Post('runs/:id/retry')
    @ApiParam(RUN_ID)
    @RequirePermission('automation.runs.manage')
    @ApiOperation({
        summary: 'Retry a workflow run',
        description: [
            'Replays a `FAILED`, `DEAD_LETTERED`, `CANCELLED` or `RETRY_SCHEDULED` run in the background. Steps that did not succeed are deleted with their approvals and waiters; the run walks the graph again and reuses the outputs of the steps that remain. Pass `from_step` to also rerun every step from that index on.',
            '',
            'Returns `{ id, status: "PENDING" }`. Answers `409` `run_not_retryable` for runs in any other status. Records an audit event.',
        ].join('\n'),
    })
    retry(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RetryRunDto) {
        return this.runs.retry(ctx, id, dto.from_step);
    }

    @Post('runs/:id/cancel')
    @ApiParam(RUN_ID)
    @RequirePermission('automation.runs.manage')
    @ApiOperation({
        summary: 'Cancel a workflow run',
        description: 'Cancels a run that is `PENDING`, `WAITING`, `AWAITING_APPROVAL` or `RETRY_SCHEDULED`. Its open steps are cancelled, pending approvals are closed as `CANCELLED` and waiters are resolved, so nothing else runs. Steps that already ran are not undone. Returns `{ id, status: "CANCELLED" }`; answers `409` `run_not_cancellable` otherwise. Records an audit event.',
    })
    cancel(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.runs.cancel(ctx, id);
    }

    @Get('dead-letter')
    @RequirePermission('automation.runs.read')
    @ApiOperation({
        summary: 'List the dead-letter queue',
        description: [
            'Returns what exhausted its retries, up to 50 of each, most recent first: `runs` (dead-lettered workflow runs in your scope), `events` (bus events that could not be processed), `deliveries` (dead-lettered outbound webhook deliveries) and `job_runs` (failed or timed-out scheduled job runs with no retry left).',
            '',
            '`deliveries` is only filled when you hold `automation.webhooks.read`, and `job_runs` only with `automation.jobs.read`; otherwise they are empty. Retry runs and deliveries, or reprocess events, with their own endpoints.',
        ].join('\n'),
    })
    deadLetter(@CurrentOrg() ctx: OrgContext) {
        return this.runs.deadLetter(ctx);
    }

    @Get('approvals')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List approval requests',
        description: [
            'Returns a page of approval requests raised by workflow approval steps, newest first, with the requested approver, the deciding approver, the run and workflow, and the step input. Each item has `eligible_membership_ids` and `can_decide` (pending and you are an eligible approver).',
            '',
            'Filter by `decision`. Without `automation.runs.read`, or with `mine=true`, you only see requests you can decide: you are the requested approver, one of the policy approvers or the escalation target. With `automation.runs.read` you see the requests of every workflow in your scope.',
        ].join('\n'),
    })
    approvals(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ApprovalQuerySchema)) query: ApprovalQuery) {
        return this.runs.approvals(ctx, query);
    }

    @Post('approvals/:id/decide')
    @ApiParam({ name: 'id', description: 'ID of the approval request (UUID).' })
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Decide an approval request',
        description: [
            'Approves or rejects a pending request with an optional `comment`. The first decision wins; the waiting run then continues on the `approved` or `rejected` path in the background. Returns the updated approval.',
            '',
            'Only a person who is an eligible approver can decide. Agents cannot: calls through MCP, the in-app assistant or a service account are refused.',
            '',
            '**Errors.** `404` `approval_not_found`; `403` `not_the_approver`; `403` `human_decision_required`; `409` `approval_decided` when someone already decided. Records an audit event and publishes `automation.approval.approved` or `automation.approval.rejected`.',
        ].join('\n'),
    })
    decide(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideApprovalDto) {
        return this.runs.decide(ctx, id, dto);
    }

    @Get('events')
    @RequirePermission('automation.runs.read')
    @ApiOperation({
        summary: 'List bus events',
        description: [
            'Returns a page of events published on the organization\'s event bus, newest first (`order_direction=asc` reverses it). Each event has its key, module, source, record, actor, trigger depth, processing state (`rules_processed_at`, `rules_matched_count`, `webhooks_processed_at`, attempts, error, `dead_lettered_at`) and the run that caused it, if any. Payloads are only on the event detail.',
            '',
            'Filter by `event_key` (end it with `*` for a prefix, e.g. `crm.*`), `module`, `source`, `entity_id`, `state` and an `occurred_at` range with `from` / `to`; `search` matches the event key.',
        ].join('\n'),
    })
    events(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(EventQuerySchema)) query: EventQuery) {
        return this.runs.eventLog(ctx, query);
    }

    @Post('events')
    @RequirePermission('automation.runs.manage')
    @ApiOperation({
        summary: 'Publish a custom event',
        description: [
            'Puts a `custom.*` event on the bus so external systems and agents can trigger workflows. Workflows with an `EVENT` trigger on the same key start, and outbound webhooks subscribed to it receive it. `payload` is exposed to workflows as `{{event.payload.*}}`; `entity_id` optionally names a record.',
            '',
            'The event is accepted asynchronously: the response is `{ accepted: true, event_key }`; find the event and the runs it caused in the bus event list. Records an audit event.',
        ].join('\n'),
    })
    publish(@CurrentOrg() ctx: OrgContext, @Body() dto: PublishEventDto) {
        return this.runs.publishCustom(ctx, dto);
    }

    @Get('events/:id')
    @ApiParam(EVENT_ID)
    @RequirePermission('automation.runs.read')
    @ApiOperation({
        summary: 'Get a bus event',
        description: 'Returns one event with its `payload` and `changes` (secret-looking keys masked), the actor member or service account, the run that caused it, and what it caused: up to 50 workflow runs and 50 outbound webhook deliveries. Answers `404` `event_not_found`.',
    })
    event(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.runs.event(ctx, id);
    }

    @Post('events/:id/reprocess')
    @ApiParam(EVENT_ID)
    @RequirePermission('automation.runs.manage')
    @ApiOperation({
        summary: 'Reprocess a bus event',
        description: 'Clears the event\'s processing error and dead-letter state and matches it against the enabled workflows again. Each workflow runs at most once per event, so workflows that already ran for it are not started twice. Returns `{ id, runs_started }`. Outbound webhooks are not sent again. Answers `404` `event_not_found`. Records an audit event.',
    })
    reprocess(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.runs.reprocess(ctx, id);
    }
}
