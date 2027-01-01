import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { ApiActivityService } from './api-activity.service';
import { ApiCallQuery, ApiCallQuerySchema } from './dto/api-call-query.schema';

@ApiTags('Admin · Agent & API activity')
@ApiBearerAuth()
@Controller('api-activity')
@UseGuards(JwtGuard, PermissionsGuard)
export class ApiActivityController {
    constructor(private readonly activity: ApiActivityService) { }

    @Get()
    @RequirePermission('organizations.api_activity.read')
    @ApiOperation({
        summary: 'List agent and API calls',
        description: [
            'Returns a page of calls made outside the web app: MCP tool calls by agents, tool calls by the in-app AI assistant, and REST API requests made with API keys, service accounts, user tokens or SCIM tokens. Requests from the web app itself are never logged. Newest first by default; sort by `created_at` or `duration_ms`.',
            '',
            'Filter by `channel`, `status`, `actor` kind, exact `operation`, `service_account_id`, `api_key_id` and a `from`/`to` time range; `search` matches the operation name or client name.',
            '',
            'Each call includes the service account, API key (name and prefix), acting member, confirming member and SCIM token when present, plus `can_decide` (the call awaits confirmation and you hold the permission it needs). The response also carries `awaiting_confirmation`, the organization-wide count of parked calls, and `last_24h`, call counts per channel (`MCP`, `ASSISTANT`, `API`) over the last 24 hours.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(ApiCallQuerySchema)) query: ApiCallQuery) {
        return this.activity.findAll(ctx, query);
    }

    @Post(':id/confirm')
    @HttpCode(200)
    @RequirePermission('organizations.api_activity.read')
    @ApiParam({ name: 'id', description: 'ID of the logged call (UUID).' })
    @ApiOperation({
        summary: 'Confirm a parked MCP call',
        description: [
            'Approves a sensitive MCP tool call that an agent made and that was parked in `AWAITING_CONFIRMATION`. The tool then runs with the arguments saved when it was parked and as the original caller (the service account, API key or member who made it, narrowed by the key\'s scopes), never with your access. You must also hold the permission the tool requires.',
            '',
            'Returns `call` (the updated call record) and `result` (the tool result). Records the `mcp_call.confirmed` audit event.',
            '',
            '**Errors.** `404` `api_call_not_found`; `409` `api_call_not_pending` when the call was already decided; `403` `permission_denied` when you lack the tool\'s permission; `409` `api_call_expired` when the saved arguments are gone (they are kept for 7 days) and the call is marked `EXPIRED`; `409` `api_key_revoked` when the API key used was revoked since.',
        ].join('\n'),
    })
    confirm(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.activity.confirm(ctx, id);
    }

    @Post(':id/reject')
    @HttpCode(200)
    @RequirePermission('organizations.api_activity.read')
    @ApiParam({ name: 'id', description: 'ID of the logged call (UUID).' })
    @ApiOperation({
        summary: 'Reject a parked MCP call',
        description: [
            'Declines a sensitive MCP tool call waiting in `AWAITING_CONFIRMATION`: the tool never runs, the call becomes `REJECTED` and its saved arguments are discarded. You must hold the permission the tool requires. Returns the updated call and records the `mcp_call.rejected` audit event.',
            '',
            'Errors: `404` `api_call_not_found`; `409` `api_call_not_pending`; `403` `permission_denied`.',
        ].join('\n'),
    })
    reject(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.activity.reject(ctx, id);
    }
}
