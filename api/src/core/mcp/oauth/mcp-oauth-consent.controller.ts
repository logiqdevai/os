import { Body, Controller, ForbiddenException, Get, HttpCode, Ip, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import type { RequestPrincipal } from '@/shared/authorization/interfaces/org-context.interface';
import { McpOAuthConsentService } from './mcp-oauth-consent.service';

const ApproveSchema = z.object({ organization_id: z.string().uuid() });

/** Only a signed-in person (user token from the app) can consent; API keys never can. */
function userOf(req: { user?: RequestPrincipal }) {
    if (req.user?.kind !== 'user' || !req.user.id) throw new ForbiddenException({ message: 'Sign in to the app to connect an MCP client', code: 'user_required' });
    return req.user.id;
}

/**
 * MCP OAuth consent (app screen /oauth/authorize). Self-service for the signed-in user: no organization context yet —
 * the person picks the organization here, and approving checks their active membership in it.
 */
@ApiTags('MCP · OAuth consent')
@ApiBearerAuth()
@Controller('mcp-oauth/requests')
@UseGuards(JwtGuard)
export class McpOAuthConsentController {
    constructor(private readonly consent: McpOAuthConsentService) { }

    @Get(':id')
    @ApiOperation({ summary: 'Pending MCP authorization request: client, requested access and the organizations the user can pick' })
    describe(@Req() req: { user?: RequestPrincipal }, @Param('id', ParseUUIDPipe) id: string) {
        return this.consent.describe(userOf(req), id);
    }

    @Post(':id/approve')
    @HttpCode(200)
    @ApiOperation({ summary: 'Approve: connect the MCP client to the chosen organization; returns the redirect back to the client' })
    approve(@Req() req: { user?: RequestPrincipal; headers: Record<string, string> }, @Ip() ip: string, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(ApproveSchema)) body: z.infer<typeof ApproveSchema>) {
        return this.consent.approve(userOf(req), id, body.organization_id, { ip_address: ip ?? null, user_agent: req.headers['user-agent'] ?? null });
    }

    @Post(':id/deny')
    @HttpCode(200)
    @ApiOperation({ summary: 'Deny: returns the redirect back to the client with error=access_denied' })
    deny(@Req() req: { user?: RequestPrincipal }, @Param('id', ParseUUIDPipe) id: string) {
        userOf(req);
        return this.consent.deny(id);
    }
}
