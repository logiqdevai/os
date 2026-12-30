import { All, Body, Controller, Headers, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireOrgMember } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext, RequestPrincipal } from '@/shared/authorization/interfaces/org-context.interface';
import { cleanClientName } from '@/core/api-calls/api-call.utils';
import { McpService } from './mcp.service';
import { McpOAuthGuard } from './oauth/mcp-oauth.guard';

/**
 * MCP endpoint (streamable HTTP, JSON responses). Authenticated with OAuth access tokens only (McpOAuthGuard):
 * the token acts as one member in one organization, and each tool call is permission-checked inside McpService
 * against the tool's own key through the central authorization service. API keys are refused here.
 */
@ApiTags('MCP')
@ApiBearerAuth()
@Controller('mcp')
export class McpController {
    constructor(private readonly mcp: McpService) { }

    @Post()
    @HttpCode(200)
    @UseGuards(McpOAuthGuard, PermissionsGuard)
    @RequireOrgMember()
    @ApiOperation({ summary: 'MCP JSON-RPC endpoint (initialize, tools/list, tools/call). OAuth 2.1 bearer token required.' })
    async handle(@CurrentOrg() ctx: OrgContext, @Req() req: { user?: RequestPrincipal }, @Body() body: any, @Headers('x-mcp-client') client: string | undefined, @Res({ passthrough: true }) res: Response) {
        // The OAuth client's registered name wins; the self-reported header is a fallback. Stored on call, audit and activity rows.
        const clientName = cleanClientName(req.user?.oauth_client_name) ?? cleanClientName(client);
        const answer = await this.mcp.handle(ctx, body, clientName);
        // Notifications (and batches of only notifications) get 202 Accepted with no body (MCP streamable HTTP).
        if (answer === null) {
            res.status(202);
            return undefined;
        }
        return answer;
    }

    /** No server-initiated SSE stream and no sessions: GET / DELETE answer 405 as the streamable HTTP transport allows. */
    @ApiOperation({ summary: 'Reject other methods on the MCP endpoint with 405 (public, no SSE stream or sessions)' })
    @All()
    @Public()
    @ApiExcludeEndpoint()
    notAllowed(@Res() res: Response) {
        res.setHeader('Allow', 'POST');
        res.status(405).json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Method not allowed' } });
    }
}
