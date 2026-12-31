import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { RulesService } from './rules.service';
import { CreateRuleDto, CreateTemplateDto, DatePreviewDto, ImportRuleDto, PublishRuleDto, RuleQuery, RuleQuerySchema, RunForRecordDto, RunRuleDto, TestNodeDto, TestRuleDto, UpdateRuleDto } from './dto/rule.dto';

const ForRecordQuerySchema = z.object({ entity_type: z.nativeEnum(RecordEntityType).describe('Record type of the page, e.g. `CRM_DEAL`, `CRM_COMPANY` or `TICKET`.') });
const TemplateQuerySchema = z.object({
    module: z.nativeEnum(ModuleKey).optional().describe('Only templates of this module.'),
    category: z.string().optional().describe('Only templates in this category (exact match).'),
    search: z.string().optional().describe('Case-insensitive text matched against the template name and description.'),
});

const RULE_ID = { name: 'id', description: 'ID of the workflow (UUID).' };

@ApiTags('Automation · Workflows')
@ApiBearerAuth()
@Controller('automation')
@UseGuards(JwtGuard, PermissionsGuard)
export class RulesController {
    constructor(private readonly rules: RulesService) { }

    @Get('rules')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'List workflows',
        description: [
            'Returns a page of workflows without their graphs: each item carries `step_count` and `has_draft` (unpublished changes exist), the `owner` and the `run_as` service account. Archived workflows are left out unless you pass `archived=true` (then only archived ones are listed) or `status=ARCHIVED`.',
            '',
            'Filter by `status`, `enabled`, `module`, `trigger_kind` and exact `trigger_key`; `search` matches the name, description and trigger key. Sorted by `updated_at` by default; `order_by` accepts `name`, `created_at`, `updated_at`, `last_run_at`, `run_count` and `failure_count`.',
            '',
            '**Visibility.** With `automation.rules.read` at organization scope you see every workflow. With a narrower scope you see organization-wide workflows plus those scoped to your branches, teams or projects.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(RuleQuerySchema)) query: RuleQuery) {
        return this.rules.findAll(ctx, query);
    }

    @Post('rules')
    @RequirePermission('automation.rules.create')
    @ApiOperation({
        summary: 'Create a workflow',
        description: [
            'Creates a workflow in `DRAFT` status, disabled. A workflow is a trigger plus a graph of blocks: `graph.nodes` must contain the node with id `trigger`, and `graph.edges` connect node outputs (`source_port`) to the next node. Get block types and their inputs from the block library and triggers from the trigger catalog.',
            '',
            '**Triggers.** `EVENT` uses an event key such as `crm.deal.won`; `SCHEDULE` uses `schedule.cron` with `trigger_config.cron` (and `timezone`) or `trigger_config.interval_seconds`; `MANUAL` uses `manual` (set `trigger_config.entity_type` to offer it on record pages); `INBOUND_WEBHOOK` uses `inbound_webhook.<slug>` of one of your inbound endpoints; `DATE_RELATIVE` uses a date trigger key with `offset_days` and `direction` (`before`, `after` or `on`).',
            '',
            '**Templates.** Pass `template_id` (a system template key or an organization template ID) without a `graph` to start from the template\'s trigger, conditions and graph.',
            '',
            '**Permission checks.** You can only use triggers and blocks whose permissions you hold yourself, unless the workflow runs as a service account and you hold `automation.service_accounts.manage`. Setting `run_as_service_account_id` needs `automation.service_accounts.manage`; `allow_destructive_actions` needs `automation.actions.destructive.enable`, and destructive or customer-facing blocks are refused without it (`400` `destructive_not_allowed`).',
            '',
            '**Errors.** `400` `rule_invalid` lists every invalid input in one message; `403` `permission_denied`; `404` `reference_not_found`, `service_account_not_found` or `template_not_found`; `409` `rule_name_taken`.',
            '',
            'Records an audit event and publishes `automation.rule.created`. Publish the workflow, then enable it, to make it run.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateRuleDto) {
        return this.rules.create(ctx, dto as unknown as Record<string, unknown>);
    }

    @Get('rules/for-record')
    @RequirePermission('automation.rules.run')
    @ApiOperation({
        summary: 'List workflows to run on a record type',
        description: 'Returns the published, enabled `MANUAL` workflows whose `trigger_config.entity_type` matches `entity_type`, sorted by name (`id`, `name`, `description` only). These are the workflows a member can start on one record with the run-for-record endpoint. Branch-, team- and project-scoped workflows outside your scope are left out.',
    })
    forRecord(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ForRecordQuerySchema)) query: z.infer<typeof ForRecordQuerySchema>) {
        return this.rules.forRecord(ctx, query.entity_type);
    }

    @Post('rules/date-preview')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Preview a date-relative trigger',
        description: [
            'Shows which records a `DATE_RELATIVE` trigger would fire for today, without saving anything. Returns the target `date`, the `total` number of matching records and up to 10 `records` (`id`, `date`, `label`).',
            '',
            'You also need the read permission of the watched records (for example the tasks read permission for a task due date); otherwise the API answers `403` `permission_denied`. An unknown `trigger_key` answers `400` `rule_invalid`.',
        ].join('\n'),
    })
    datePreview(@CurrentOrg() ctx: OrgContext, @Body() dto: DatePreviewDto) {
        return this.rules.previewDateTrigger(ctx, dto.trigger_key, dto.trigger_config ?? {});
    }

    @Post('rules/import')
    @RequirePermission('automation.rules.create')
    @ApiOperation({
        summary: 'Import a workflow',
        description: [
            'Creates a new `DRAFT` workflow from the body returned by the export endpoint (pass it as `rule`). Scope, owner and run-as account are not imported: the copy is organization-wide, owned by you and runs without a service account. When the name is taken, a number is appended, for example `Lead follow-up (2)`.',
            '',
            'The definition is validated like on create, including your permissions for its triggers and blocks. Records an audit event and publishes `automation.rule.created`.',
        ].join('\n'),
    })
    import(@CurrentOrg() ctx: OrgContext, @Body() dto: ImportRuleDto) {
        return this.rules.import(ctx, dto.rule);
    }

    @Get('rules/:id')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Get a workflow',
        description: [
            'Returns one workflow with its live definition (`trigger_*`, `conditions`, `graph`, scope and run settings) and, when it has unpublished changes, `draft_definition` with who saved it and when.',
            '',
            'Also includes the `owner`, `run_as` service account, scope `branch` / `team` / `project`, the source `template`, the schedule job of a scheduled workflow (`scheduled_jobs` with `next_run_at`), and counts of versions and runs. Answers `404` `rule_not_found` when the workflow does not exist or is outside your scope.',
        ].join('\n'),
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.findOne(ctx, id);
    }

    @Patch('rules/:id')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.update')
    @ApiOperation({
        summary: 'Update a workflow',
        description: [
            'Changes a workflow; omitted fields keep their value. A `DRAFT` workflow is edited in place. For a `PUBLISHED` workflow, definition changes are saved to `draft_definition` and the live version keeps running until you publish; `owner_membership_id` and `run_as_service_account_id` apply immediately in both cases. `template_id` is ignored.',
            '',
            'The merged definition is validated like on create, with the same permission checks and errors. Answers `409` `rule_archived` for an archived workflow. Records an audit event (`automation.rule.updated` for drafts, `automation.rule.draft_saved` for published workflows).',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRuleDto) {
        return this.rules.update(ctx, id, dto as unknown as Record<string, unknown>);
    }

    @Post('rules/:id/discard-draft')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.update')
    @ApiOperation({
        summary: 'Discard unpublished changes',
        description: 'Deletes the `draft_definition` of a published workflow, so the editor shows the live version again. The live version is not touched. Records an audit event and returns the workflow.',
    })
    discardDraft(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.discardDraft(ctx, id);
    }

    @Post('rules/:id/publish')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.enable')
    @ApiOperation({
        summary: 'Publish a workflow',
        description: [
            'Makes the current draft live: the draft (or, for a first publish, the definition) is copied over the live definition and saved as a new immutable version with your optional `change_summary`. The workflow moves to `PUBLISHED` and the draft is cleared. Runs already in progress continue on the version they started with.',
            '',
            'Publishing does not enable the workflow; use the enable endpoint for that. For a scheduled workflow the schedule job is created or updated; a date-relative workflow that is enabled is checked against today\'s records right away.',
            '',
            '**Errors.** `400` `rule_no_steps` when no block is connected to the trigger; `400` `rule_invalid` and the other validation errors of create; `409` `rule_archived`. Records an audit event and publishes `automation.rule.published` with the `version`.',
        ].join('\n'),
    })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PublishRuleDto) {
        return this.rules.publish(ctx, id, dto.change_summary);
    }

    @Post('rules/:id/enable')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.enable')
    @ApiOperation({
        summary: 'Enable a workflow',
        description: 'Turns a published workflow on, so its trigger starts runs. A scheduled workflow\'s job becomes active and a date-relative workflow is checked against today\'s records right away. Answers `409` `rule_not_published` for a workflow that was never published. Enabling an enabled workflow changes nothing. Records an audit event and publishes `automation.rule.enabled`.',
    })
    enable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.setEnabled(ctx, id, true);
    }

    @Post('rules/:id/disable')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.enable')
    @ApiOperation({
        summary: 'Disable a workflow',
        description: 'Turns a workflow off: its trigger no longer starts runs and a scheduled workflow\'s job is paused. Runs already in progress are not cancelled (cancel them from the run history). Disabling a disabled workflow changes nothing. Records an audit event and publishes `automation.rule.disabled`.',
    })
    disable(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.setEnabled(ctx, id, false);
    }

    @Post('rules/:id/duplicate')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.create')
    @ApiOperation({
        summary: 'Duplicate a workflow',
        description: 'Creates a new `DRAFT` copy of the workflow, including unpublished changes, named `<name> (copy)` (or `(copy 2)`, `(copy 3)` … when taken). You own the copy; it keeps the run-as service account. Records an audit event and publishes `automation.rule.created`. Returns the new workflow.',
    })
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.duplicate(ctx, id);
    }

    @Post('rules/:id/archive')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.delete')
    @ApiOperation({
        summary: 'Archive a workflow',
        description: 'Moves the workflow to `ARCHIVED` and disables it; a scheduled workflow\'s schedule job is paused. Runs already in progress are not cancelled. Archived workflows are kept with their versions and run history, never purged, and cannot be edited or published until restored. Records an audit event and publishes `automation.rule.archived`.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.archive(ctx, id);
    }

    @Post('rules/:id/restore')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.delete')
    @ApiOperation({
        summary: 'Restore an archived workflow',
        description: 'Brings an archived workflow back as `PUBLISHED` (if it had been published) or `DRAFT`. It stays disabled until you enable it. Restoring a workflow that is not archived changes nothing. Records an audit event and publishes `automation.rule.restored`.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.restore(ctx, id);
    }

    @Delete('rules/:id')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.delete')
    @ApiOperation({
        summary: 'Delete a workflow',
        description: [
            'Moves the workflow to the Automation trash, where it can be restored until the trash period ends; after that it is deleted permanently with its versions, runs and schedule job.',
            '',
            'A trashed workflow stops running at once: event and date triggers skip it, its schedule job is paused, and its open runs (pending, waiting, awaiting approval or scheduled for retry) are cancelled with `error_code: rule_trashed`, together with their pending approvals. Its `enabled` flag is kept, so restoring it from the trash re-arms a workflow that was on.',
        ].join('\n'),
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.remove(ctx, id);
    }

    @Get('rules/:id/versions')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'List workflow versions',
        description: 'Returns every published version of the workflow, newest first: the full definition of that version (trigger, conditions, graph, scope, settings), `change_summary`, the `author`, `superseded_at` for versions that are no longer live, and the number of runs made with it.',
    })
    versions(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.versions(ctx, id);
    }

    @Post('rules/:id/versions/:version/restore')
    @ApiParam(RULE_ID)
    @ApiParam({ name: 'version', description: 'Version number to restore (integer, as listed by the versions endpoint).' })
    @RequirePermission('automation.rules.update', 'automation.rules.enable')
    @ApiOperation({
        summary: 'Restore a workflow version',
        description: 'Publishes an earlier version again as a new version with the change summary `Restored version <n>`. History is never rewritten. Any unpublished draft is replaced. The definition is validated and published like on the publish endpoint. Answers `404` `rule_version_not_found` when the version does not exist.',
    })
    restoreVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('version', ParseIntPipe) version: number) {
        return this.rules.restoreVersion(ctx, id, version);
    }

    @Get('rules/:id/export')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Export a workflow',
        description: 'Returns the live definition as a portable JSON document: `{ format: "logiqdev.automation.rule", version: 2, exported_at, rule }`. Pinned test samples and the owner are left out. Pass the whole document to the import endpoint (as `rule`) to recreate the workflow here or in another organization. Records an audit event.',
    })
    export(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.export(ctx, id);
    }

    @Post('rules/:id/run')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.run')
    @ApiOperation({
        summary: 'Run a workflow now',
        description: [
            'Starts a live run of the published version right away, as if its trigger had fired. Steps really execute. The trigger event is built from `payload` (available as `{{event.payload.*}}`; defaults to the trigger\'s sample payload) and the optional `entity_id`.',
            '',
            'Returns the new run. It usually starts as `PENDING` and executes in the background; follow it with the run endpoint. When the workflow or organization rate limit is reached the run is recorded as `SKIPPED` with `error_code: rate_limited`.',
            '',
            '**Errors.** `409` `rule_not_published`; `409` `run_not_started` when the event does not match the workflow\'s branch, team or project scope. Records an audit event.',
        ].join('\n'),
    })
    run(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RunRuleDto) {
        return this.rules.runNow(ctx, id, dto);
    }

    @Post('rules/:id/run-for-record')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.run')
    @ApiOperation({
        summary: 'Run a workflow for a record',
        description: [
            'Starts a live run of a `MANUAL` workflow for one record. The event carries `entity_type`, `entity_id` and `payload: { record_id, entity_type }`; you are recorded as the actor. Returns the new run, which executes in the background.',
            '',
            '**Errors.** `400` `rule_not_for_record` when the workflow is not manual or is offered on another record type; `409` `rule_disabled`; `409` `run_not_started` when the record is outside the workflow\'s scope. Records an audit event.',
        ].join('\n'),
    })
    runForRecord(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RunForRecordDto) {
        return this.rules.runForRecord(ctx, id, dto.entity_type, dto.entity_id);
    }

    @Post('rules/:id/nodes/:nodeId/test')
    @ApiParam(RULE_ID)
    @ApiParam({ name: 'nodeId', description: 'ID of the block in the workflow graph, e.g. `send_email`.' })
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Test one block',
        description: [
            'Runs a single block with sample data, using your own permissions, and returns `{ ok, port, output, inputs }`: the output port it took, its output and its resolved inputs. Outputs of earlier blocks come from their pinned samples; the trigger event comes from `payload` or the trigger\'s sample. Tests the draft by default (`use_draft: false` tests the live version).',
            '',
            'Blocks that only read always run. Blocks that write (create, update, send) return a dry-run description unless you pass `execute: true`, which needs `automation.rules.update` (`403` `permission_denied` otherwise). A failing block answers `200` with `ok: false` and the `error`. Records an audit event.',
        ].join('\n'),
    })
    testNode(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('nodeId') nodeId: string, @Body() dto: TestNodeDto) {
        return this.rules.testNode(ctx, id, nodeId, dto);
    }

    @Post('rules/:id/test')
    @ApiParam(RULE_ID)
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Test a workflow',
        description: [
            'Runs the whole workflow against a sample event and returns the run, which you can inspect with the run endpoint. Uses the draft when there is one (`use_draft: false` uses the live version) and works on unpublished workflows.',
            '',
            '- `DRY_RUN` (default): conditions and branches are evaluated, but module actions, notifications and webhook calls do not execute; each step records what it would have done.',
            '- `TEST`: the steps really execute, as a run marked `TEST`. Needs `automation.rules.update` (`403` `permission_denied` otherwise).',
            '',
            'Test runs are not retried and do not count toward rate limits. Records an audit event.',
        ].join('\n'),
    })
    test(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TestRuleDto) {
        return this.rules.test(ctx, id, dto);
    }

    @Get('templates')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'List workflow templates',
        description: 'Returns the built-in system templates followed by your organization\'s published templates. Each has `key`, `name`, `description`, `module`, `category`, `is_system`, `usage_count` and the `definition` (trigger, conditions and graph). System templates have `id: null`; start from one by passing its `key` as `template_id` when you create a workflow. Filter by `module` and `category`; `search` matches name and description.',
    })
    templates(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TemplateQuerySchema)) query: z.infer<typeof TemplateQuerySchema>) {
        return this.rules.templates(ctx, query);
    }

    @Post('templates')
    @RequirePermission('automation.templates.manage')
    @ApiOperation({
        summary: 'Create a workflow template',
        description: 'Saves the live definition of an existing workflow (`from_rule_id`) as an organization template: trigger, conditions and graph, without pinned test samples. A unique `key` is generated from the name. Members of the organization can then start new workflows from it. Answers `404` `rule_not_found` when the workflow is not visible to you. Records an audit event.',
    })
    createTemplate(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTemplateDto) {
        return this.rules.createTemplate(ctx, dto);
    }

    @Delete('templates/:id')
    @ApiParam({ name: 'id', description: 'ID of the organization template (UUID). System templates cannot be deleted.' })
    @RequirePermission('automation.templates.manage')
    @ApiOperation({
        summary: 'Delete a workflow template',
        description: 'Permanently deletes an organization template. Workflows created from it are not affected. Answers `404` `template_not_found` for system templates and templates of other organizations. Records an audit event and returns `{ success: true }`.',
    })
    removeTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.rules.removeTemplate(ctx, id);
    }
}
