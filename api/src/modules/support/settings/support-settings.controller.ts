import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SupportSettingsService } from './support-settings.service';
import { UpdateSupportSettingsDto } from './dto/support-settings.dto';

@ApiTags('Support · Settings')
@ApiBearerAuth()
@Controller('support/settings')
@UseGuards(JwtGuard, PermissionsGuard)
export class SupportSettingsController {
    constructor(private readonly settings: SupportSettingsService) { }

    @Get()
    @RequireAnyPermission('support.settings.manage', 'support.ai.configure', 'support.tickets.read', 'support.conversations.read')
    @ApiOperation({
        summary: 'Get support settings',
        description: 'Returns the organization-wide support settings: ticket reference prefix, default inbox and SLA policy, auto-close, CSAT survey options, default email signature, ticket-to-task priority mapping and AI options. `ai_provider_connected` tells whether the organization has an active AI connection. The first call creates the settings with defaults, together with the default statuses, inbox and SLA policy.',
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx);
    }

    @Patch()
    @RequireAnyPermission('support.settings.manage', 'support.ai.configure')
    @ApiOperation({
        summary: 'Update support settings',
        description: [
            'Updates the fields you send and returns the settings. AI fields (`ai_agent_enabled`, `ai_model`, `ai_auto_classify_threshold`, `ai_require_reply_approval`, `ai_require_task_approval`, `ai_escalation_intents`) need `support.ai.configure`; all other fields need `support.settings.manage` (`403` `permission_denied`).',
            '',
            'Setting `default_inbox_id` or `default_sla_policy_id` also makes that inbox or policy the default one. A new `ticket_prefix` applies to tickets created afterwards. Records an audit event and publishes `support.settings.updated`. Answers `404` `inbox_not_found` or `sla_policy_not_found` for unknown or archived defaults, and `400` `ai_model_provider_mismatch` when `ai_model` is not a model of the connected AI provider.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateSupportSettingsDto) {
        return this.settings.update(ctx, dto);
    }
}
