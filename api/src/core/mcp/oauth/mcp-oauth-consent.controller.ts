import { Body, Controller, ForbiddenException, Get, HttpCode, Ip, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import type { RequestPrincipal } from '@/shared/authorization/interfaces/org-context.interface';
import { McpOAuthConsentService } from './mcp-oauth-consent.service';
import { ApproveSchema } from './dto/mcp-oauth-consent.dto';

/** Only a signed-in person (user token from the app) can consent; API keys never can. */
function userOf(req: { user?: RequestPrincipal }) {
    if (req.user?.kind !== 'user' || !req.user.id) throw new ForbiddenException({ message: 'Sign in to the app to connect an MCP client', code: 'user_required' });
    return req.user.id;
}

/** Organizations an administrator signed this session out of: the session cannot connect an MCP client to them. */
const revokedOf = (req: { user?: RequestPrincipal }) => (req.user?.kind === 'user' ? req.user.revoked_organization_ids ?? [] : []);

/**
 * MCP OAuth consent (app screen /oauth/authorize). Self-service for the signed-in user: no organization context yet —
 * the person picks one or more organizations here, and approving checks their active membership in each.
 */
@ApiTags('MCP · OAuth consent')
@ApiBearerAuth()
@Controller('mcp-oauth/requests')
@UseGuards(JwtGuard)
export class McpOAuthConsentController {
    constructor(private readonly consent: McpOAuthConsentService) { }

    @Get(':id')
@ApiParam({ name: 'id', description: 'ID of the pending MCP authorization request (UUID), from the `request` parameter of the consent page URL.' })
    @ApiOperation({
        summary: 'Get an MCP authorization request',
        description: [
            'Returns what a consent screen needs to show for a pending MCP OAuth request: the `client` asking for access (name, website, logo, software and registration date), the host it will redirect back to (`redirect_host`), the requested `scopes`, and the organizations you can connect it to (organizations an administrator signed this session out of are left out). Each organization says whether this client is `already_connected` to it.',
            '',
            'Only a signed-in user can call this; API keys get `403` `user_required`. `410` `mcp_authorization_expired` when the request has expired, `410` `mcp_client_unknown` when the client is no longer registered.',
        ].join('\n'),
    })
    describe(@Req() req: { user?: RequestPrincipal }, @Param('id', ParseUUIDPipe) id: string) {
        return this.consent.describe(userOf(req), id, revokedOf(req));
    }

    @Post(':id/approve')
    @HttpCode(200)
@ApiParam({ name: 'id', description: 'ID of the pending MCP authorization request (UUID), from the `request` parameter of the consent page URL.' })
    @ApiOperation({
        summary: 'Approve an MCP authorization request',
        description: [
            'Connects the MCP client to the organizations in `organization_ids`, acting as your membership in each. `default_organization_id` (one of them; the first when omitted) is where a tool call runs when it names no organization; the others are reached with the tools\' optional `organization_id`. Returns `redirect_url`: send the browser there to hand a one-time authorization code back to the client, which exchanges it for an access token that covers all of them.',
            '',
            'There is one connection per member, client and organization: approving again renews the existing connection with the newly requested scopes instead of adding another. Every organization is checked before anything is written, so one refusal connects none. Records an audit event in each organization. The client then acts with your own permissions there.',
            '',
            '**Errors.** `403` `user_required` for API keys; `404` `organization_not_found` or `403` `membership_inactive` when you are not an active member of one of them; `403` `no_module_access` when you cannot open any module in one of them; `401` `session_revoked` when an administrator of one of them signed this session out of it; `410` `mcp_authorization_expired`; `400` `mcp_client_unknown`.',
        ].join('\n'),
    })
    approve(@Req() req: { user?: RequestPrincipal; headers: Record<string, string> }, @Ip() ip: string, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(ApproveSchema)) body: z.infer<typeof ApproveSchema>) {
        return this.consent.approve(userOf(req), id, body, revokedOf(req), { ip_address: ip ?? null, user_agent: req.headers['user-agent'] ?? null });
    }

    @Post(':id/deny')
    @HttpCode(200)
@ApiParam({ name: 'id', description: 'ID of the pending MCP authorization request (UUID), from the `request` parameter of the consent page URL.' })
    @ApiOperation({
        summary: 'Deny an MCP authorization request',
        description: 'Refuses the pending request and discards it. Returns `redirect_url`, the client redirect address with `error=access_denied`, so the client learns the user said no. `403` `user_required` for API keys; `410` `mcp_authorization_expired` when the request has already expired.',
    })
    deny(@Req() req: { user?: RequestPrincipal }, @Param('id', ParseUUIDPipe) id: string) {
        userOf(req);
        return this.consent.deny(id);
    }
}
