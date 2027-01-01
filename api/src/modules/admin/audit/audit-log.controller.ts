import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { AuditLogService } from './audit-log.service';
import { AuditQuery, AuditQuerySchema } from './dto/audit-log-query.schema';

@ApiTags('Admin · Audit log')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class AuditLogController {
    constructor(private readonly audit: AuditLogService) { }

    @Get('audit-events')
    @RequirePermission('organizations.audit.read')
    @ApiOperation({
        summary: 'List audit events',
        description: [
            'Returns a page of the organization\'s immutable audit log, newest first (`order_direction=asc` for oldest first). Default page size is 50, up to 200.',
            '',
            'Filter by `event_type` (comma-separated), actor (`actor_user_id`, `actor_type`, `actor_service_account_id`, `api_key_id`), resource (`resource_type`, `resource_id`), `outcome`, `branch_id`, `channel` (comma-separated), MCP details (`mcp_tool_name`, `mcp_client_name`, `mcp_tool_call_id`) and a `from`/`to` time range. `search` matches the event type, resource ID, IP address, MCP tool name or client name.',
            '',
            'Each event includes the acting user, plus the service account, API key (name and prefix) and confirming member when present. Events keep plain IDs, so these are `null` once the record no longer exists.',
            '',
            '**Visibility.** With `organizations.audit.read` at branch scope you only see events recorded for your branches.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(AuditQuerySchema)) query: AuditQuery) {
        return this.audit.findAll(ctx, query);
    }

    @Get('audit-events/:id')
    @RequirePermission('organizations.audit.read')
    @ApiParam({ name: 'id', description: 'ID of the audit event (UUID).' })
    @ApiOperation({
        summary: 'Get an audit event',
        description: 'Returns one audit event with its metadata, actor and credential details, plus `related`: up to 10 other recent events on the same resource, newest first. Branch-scoped readers only see events of their branches. Answers `404` `audit_event_not_found` otherwise.',
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.audit.findOne(ctx, id);
    }

    @Get('audit-event-types')
    @RequirePermission('organizations.audit.read')
    @ApiOperation({
        summary: 'List audit event types',
        description: 'Returns the catalog of identity and access event types (users, members, roles, permissions, keys, SSO and other administration events). Each entry has `event_type`, the `resource` type it applies to, a `description`, `sensitive` and `notifyAdmins` (whether organization admins get a security notification). Use it to build event type filters. Other modules may write further event types that are not in this catalog.',
    })
    types() {
        return this.audit.types();
    }
}
