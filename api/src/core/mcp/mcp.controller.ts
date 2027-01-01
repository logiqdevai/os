import { All, Body, Controller, Headers, HttpCode, Ip, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiBody, ApiExcludeEndpoint, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, Public, RequireOrgMember } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext, RequestPrincipal } from '@/shared/authorization/interfaces/org-context.interface';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { cleanClientName } from '@/core/api-calls/api-call.utils';
import { McpService } from './mcp.service';
import { McpOAuthGuard } from './oauth/mcp-oauth.guard';
import { McpOAuthProvider } from './oauth/mcp-oauth.provider';
import { McpConnection } from './interfaces/mcp.interface';

/**
 * MCP endpoint (streamable HTTP, JSON responses). Authenticated with OAuth access tokens only (McpOAuthGuard):
 * the token acts as one member in one or more organizations (one grant each), and each tool call is permission-checked
 * inside McpService against the tool's own key, in the organization it runs in, through the central authorization
 * service. API keys are refused here.
 */
@ApiTags('MCP · Server')
@ApiBearerAuth()
@Controller('mcp')
export class McpController {
    constructor(
        private readonly mcp: McpService,
        private readonly authorization: AuthorizationService,
        private readonly provider: McpOAuthProvider,
    ) { }

    /** Tokens with more than one organization: tool calls may name one of them (contexts cached for the request). */
    private connectionOf(ctx: OrgContext, principal: RequestPrincipal | undefined, meta: { ip_address: string | null; user_agent: string | null }): McpConnection | undefined {
        const organizations = principal?.oauth_organizations ?? [];
        if (!principal || organizations.length < 2) return undefined;
        const contexts = new Map<string, Promise<OrgContext>>([[ctx.organization_id, Promise.resolve(ctx)]]);
        return {
            organizations,
            contextIn: (organizationId) => {
                let found = contexts.get(organizationId);
                if (!found) {
                    found = this.authorization.oauthContextIn(principal, organizationId, meta);
                    contexts.set(organizationId, found);
                    const grant = organizations.find((o) => o.organization_id === organizationId);
                    if (grant) this.provider.touch(grant.grant_id);
                }
                return found;
            },
        };
    }

    @Post()
    @HttpCode(200)
    @UseGuards(McpOAuthGuard, PermissionsGuard)
    @RequireOrgMember()
    @ApiHeader({ name: 'X-MCP-Client', required: false, description: 'Name of the MCP client, shown in activity logs and audit events. Only used when the OAuth client registered no name.' })
    @ApiBody({
        description: 'A JSON-RPC 2.0 request, notification, or an array of them (batch).',
        schema: {
            oneOf: [
                {
                    type: 'object',
                    required: ['jsonrpc', 'method'],
                    properties: {
                        jsonrpc: { type: 'string', enum: ['2.0'] },
                        id: { oneOf: [{ type: 'string' }, { type: 'number' }], description: 'Request id. Omit it to send a notification, which gets no answer.' },
                        method: { type: 'string', enum: ['initialize', 'notifications/initialized', 'ping', 'tools/list', 'tools/call', 'resources/list', 'resources/templates/list', 'resources/read'] },
                        params: { type: 'object', additionalProperties: true, description: 'Method parameters, for example `{ "name": "crm_contacts_list", "arguments": { ... } }` for `tools/call`, or `{ "uri": "guide://articles/<slug>" }` for `resources/read`.' },
                    },
                },
                { type: 'array', items: { type: 'object', additionalProperties: true } },
            ],
        },
    })
    @ApiOperation({
        summary: 'Send an MCP request',
        description: [
            'The Model Context Protocol endpoint (streamable HTTP transport, JSON responses only, no sessions). AI clients such as Claude or ChatGPT connect here to list and call the tools of Logiqdev OS. Supported methods: `initialize`, `ping`, `tools/list`, `tools/call`, `resources/list`, `resources/templates/list` and `resources/read` (Guide articles as `guide://articles/<slug>`).',
            '',
            '**Authentication.** Only OAuth 2.1 access tokens are accepted; API keys and app sign-in tokens are refused with `401` `invalid_token`. A `401` carries a `WWW-Authenticate` header with the protected resource metadata URL, from which MCP clients discover the authorization server and start the OAuth flow. The token acts as you in the organizations you picked on the consent screen.',
            '',
            '**Several organizations.** When the token covers more than one organization, `tools/list` also lists `mcp_organizations_list` (the organizations with their ids, default first) and every tool takes an optional `organization_id`. A call without it runs in the default organization. Each call runs with your membership in that organization and is logged there.',
            '',
            "**Permissions.** `tools/list` returns only the tools you may use; tools set to Never by the organization or by you are hidden. Every `tools/call` is checked against that tool's own permission key with your normal scope. Write tools that require confirmation are marked with `destructiveHint: true`.",
            '',
            '**Responses.** A request gets a JSON-RPC response with `result` or `error` (`-32601` unknown method or resource, `-32000` other failures, with the message). A notification, or a batch of only notifications, gets `202 Accepted` with no body. GET and DELETE on this path answer `405`.',
        ].join('\n'),
    })
    async handle(
        @CurrentOrg() ctx: OrgContext,
        @Req() req: { user?: RequestPrincipal; headers: Record<string, string | undefined> },
        @Ip() ip: string | undefined,
        @Body() body: any,
        @Headers('x-mcp-client') client: string | undefined,
        @Res({ passthrough: true }) res: Response,
    ) {
        // The OAuth client's registered name wins; the self-reported header is a fallback. Stored on call, audit and activity rows.
        const clientName = cleanClientName(req.user?.oauth_client_name) ?? cleanClientName(client);
        const connection = this.connectionOf(ctx, req.user, { ip_address: ip ?? null, user_agent: req.headers['user-agent'] ?? null });
        const answer = await this.mcp.handle(ctx, body, clientName, connection);
        // Notifications (and batches of only notifications) get 202 Accepted with no body (MCP streamable HTTP).
        if (answer === null) {
            res.status(202);
            return undefined;
        }
        return answer;
    }

    /** No server-initiated SSE stream and no sessions: GET / DELETE answer 405 as the streamable HTTP transport allows. */
    @ApiOperation({ summary: 'Reject other methods on the MCP endpoint', description: 'GET, DELETE and other methods answer `405` with `Allow: POST`: the server offers no SSE stream and no sessions.' })
    @All()
    @Public()
    @ApiExcludeEndpoint()
    notAllowed(@Res() res: Response) {
        res.setHeader('Allow', 'POST');
        res.status(405).json({ jsonrpc: '2.0', id: null, error: { code: -32000, message: 'Method not allowed' } });
    }
}
