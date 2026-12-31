import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { AutomationInsightsService } from './automation-insights.service';
import { AutomationSettingsService } from './automation-settings.service';
import { BlockRegistryService } from '../catalog/block-registry.service';
import { UpdateAutomationSettingsDto } from './dto/update-automation-settings.dto';

const CatalogQuerySchema = z.object({
    module: z.nativeEnum(ModuleKey).optional().describe('Only triggers of this module.'),
    search: z.string().optional().describe('Case-insensitive text matched against the trigger key and name.'),
});
const LookupQuerySchema = z.object({
    kind: z.string().max(40).describe('Record kind: `company`, `contact`, `deal`, `lead`, `project`, `task`, `ticket`, `channel`, `space`, `contract`, `proposal` or `invoice`.'),
    search: z.string().max(100).optional().describe('Text to search for in the records of that kind.'),
    id: z.string().max(100).optional().describe('Look up one record by ID, e.g. to show the label of a value already saved in a block.'),
});
const ScopeQuerySchema = z.object({ search: z.string().max(100).optional().describe('Case-insensitive text matched against team and project names.') });
const UsageQuerySchema = z.object({ days: z.coerce.number().int().min(1).max(90).optional().default(30).describe('Number of days to cover, counting back from today (1–90, default 30).') });

@ApiTags('Automation · Catalog & settings')
@ApiBearerAuth()
@Controller('automation')
@UseGuards(JwtGuard, PermissionsGuard)
export class AutomationSettingsController {
    constructor(
        private readonly settings: AutomationSettingsService,
        private readonly insights: AutomationInsightsService,
        private readonly blocks: BlockRegistryService,
    ) { }

    @Get('overview')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Get the automation overview',
        description: [
            'Returns dashboard figures for the workflows in your scope: `rules` (total, enabled, drafts), `top_failing_rules` (5 with the most failures) and `pending_approvals_mine`.',
            '',
            '`runs` (live runs and failures in the last 24 hours, waiting runs, 7-day success rate, average duration and counts by status) and `recent_runs` (last 8) need `automation.runs.read`; otherwise they are `null` and empty. `dead_lettered_deliveries_7d` needs `automation.webhooks.read` and `failing_jobs` needs `automation.jobs.read`; otherwise they are `null`.',
        ].join('\n'),
    })
    overview(@CurrentOrg() ctx: OrgContext) {
        return this.insights.overview(ctx);
    }

    @ApiOperation({
        summary: 'Get automation usage',
        description: 'Returns organization-wide usage for the last `days` days (default 30): `runs_total` and `runs_by_day` (succeeded, failed, other) for runs of every mode, `steps_total`, the 10 most frequent bus events (`top_events`), outbound webhook deliveries by status and `job_runs_total`. Use it to watch volume against your rate limits.',
    })
    @Get('usage')
    @RequirePermission('automation.runs.read')
    usage(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(UsageQuerySchema)) query: z.infer<typeof UsageQuerySchema>) {
        return this.insights.usage(ctx, query.days);
    }

    @Get('agents')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Get the AI agents and MCP overview',
        description: [
            'Read-only overview for the last `days` days (default 30). `service_accounts` lists the service accounts your workflows run as (and the organization default) with their status, expiry, owner, the workflows using them and their live run and failure counts.',
            '',
            '`mcp` holds MCP tool-call statistics: totals by status, calls awaiting confirmation, calls made by workflows, top tools with average duration, calls by service account, API key and client, a daily series and the latest failures. It is `null` unless you hold `organizations.api_activity.read`. `can` tells which related admin areas you may open.',
        ].join('\n'),
    })
    agents(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(UsageQuerySchema)) query: z.infer<typeof UsageQuerySchema>) {
        return this.insights.agentsOverview(ctx, query.days);
    }

    @Get('triggers')
    @RequireAnyPermission('automation.rules.read', 'automation.webhooks.read')
    @ApiOperation({
        summary: 'List triggers',
        description: [
            'Returns the trigger catalog: every event, schedule, date, manual and inbound-webhook trigger with its key, module, name, description, kind, payload `fields`, `sample_payload` and `required_permission`. Each entry tells whether you `can_use` it, whether its module is enabled (`module_enabled`), and how often it occurred in the last 30 days (`seen_30d`, `last_seen_at`).',
            '',
            'Event keys seen on your bus in the last 30 days that are not in the catalog are appended with `source: "discovered"` (custom events, for example). The same list is the event picker for outbound webhook subscriptions. Filter by `module` and `search`.',
        ].join('\n'),
    })
    triggers(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(CatalogQuerySchema)) query: z.infer<typeof CatalogQuerySchema>) {
        return this.insights.triggers(ctx, query);
    }

    @Get('blocks')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'List workflow blocks',
        description: [
            'Returns the block library used to build workflow graphs:',
            '',
            '- `blocks`: built-in blocks (categories `logic`, `data`, `flow`, `people`, `ai`, `communication`) and curated module blocks, with their input `fields`, output `ports` (or `dynamic_ports` when ports depend on inputs), `required_permissions`, `is_destructive`, `can_use` and `module_enabled`.',
            '- `tools`: one block per MCP tool of an enabled module, keyed `tool.<tool_name>`, with its permission, `read_only`, `is_destructive` and `can_use`. Fetch a tool\'s input schema with the tool block endpoint.',
            '- `filters`: template filters available in `{{…}}` expressions, and `lookups`: record kinds for the record picker.',
        ].join('\n'),
    })
    blocksLibrary(@CurrentOrg() ctx: OrgContext) {
        return this.blocks.library(ctx);
    }

    @Get('blocks/tools/:name')
    @ApiParam({ name: 'name', description: 'Name of the MCP tool, e.g. `crm_companies_update` (without the `tool.` prefix).' })
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Get a tool block',
        description: 'Returns one MCP tool as a workflow block: `key` (`tool.<name>`), description, module, permission, `read_only`, `is_destructive`, `can_use`, the tool\'s `input_schema` (JSON Schema) and `hints` that mark inputs taking a record (`record: "company"`), a member or a list of members. Answers `404` `tool_not_found` when the tool does not exist or its module is not enabled.',
    })
    toolBlock(@CurrentOrg() ctx: OrgContext, @Param('name') name: string) {
        return this.blocks.toolDetail(ctx, name);
    }

    @Get('lookup')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Look up records for a block input',
        description: 'Searches records of one `kind` to fill a block input, and returns up to 20 as `{ data: [{ id, label, hint }] }`. The search runs the module\'s list tool as you, so your permissions and scope apply. Answers `400` `lookup_unknown` for an unknown kind and `403` `permission_denied` when you cannot read that kind of record.',
    })
    lookup(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(LookupQuerySchema)) query: z.infer<typeof LookupQuerySchema>) {
        return this.blocks.lookup(ctx, query.kind, query.search, query.id);
    }

    @Get('scope-options')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'List scope options',
        description: 'Returns the choices for a workflow\'s scope and for approval policy approvers: active `branches`, `teams` and `roles` (up to 200 each; roles flag `is_template` for platform role templates), and up to 50 `projects`. Projects are only listed when you hold `projects.projects.read`, narrowed to your project scope. `search` filters teams and projects by name.',
    })
    scopeOptions(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ScopeQuerySchema)) query: z.infer<typeof ScopeQuerySchema>) {
        return this.insights.scopeOptions(ctx, query.search);
    }

    @Get('settings')
    @RequirePermission('automation.rules.read')
    @ApiOperation({
        summary: 'Get automation settings',
        description: 'Returns the organization\'s automation guardrails: rate limits, loop depth, retry defaults, destructive-action switches (with who enabled them and when), retention periods, dead-letter alerts, the AI confidence threshold and the `default_service_account`. Default values are created on first read.',
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx);
    }

    @Patch('settings')
    @RequirePermission('automation.settings.manage')
    @ApiOperation({
        summary: 'Update automation settings',
        description: [
            'Changes the organization\'s automation guardrails; omitted fields keep their value. Changes apply to runs started afterwards.',
            '',
            'Changing `destructive_actions_enabled` needs `automation.actions.destructive.enable`, and changing `default_service_account_id` needs `automation.service_accounts.manage` (`403` `permission_denied` otherwise). The default service account must be active (`400` `service_account_inactive`, `404` `service_account_not_found`). Unknown dead-letter recipients answer `400` `membership_not_found`.',
            '',
            'Records an audit event with the previous values and publishes `automation.settings.updated`. Returns the updated settings.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateAutomationSettingsDto) {
        return this.settings.update(ctx, dto);
    }
}
