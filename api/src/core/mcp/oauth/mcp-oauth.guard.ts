import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Response } from 'express';
import type { RequestPrincipal } from '@/shared/authorization/interfaces/org-context.interface';
import { McpOAuthProvider } from './mcp-oauth.provider';
import { McpTokenExtra } from './interfaces/mcp-oauth.interface';

/**
 * Authenticates /mcp with an OAuth access token only (MCP authorization spec). API keys and app user tokens are
 * refused here (they keep working for REST). On failure the 401 carries `WWW-Authenticate` with the protected
 * resource metadata URL, which is how MCP clients discover the authorization server and start the OAuth flow.
 * Also marks the request channel as `mcp` before PermissionsGuard builds the organization context (for the token's
 * default organization; a tool call can name another organization of the token, see McpController).
 */
@Injectable()
export class McpOAuthGuard implements CanActivate {
    constructor(private readonly provider: McpOAuthProvider) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest();
        const res = context.switchToHttp().getResponse<Response>();
        req.lqChannel = 'mcp';
        const header: string | undefined = req.headers['authorization'];
        const token = header?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
        const reject = (error: string, description: string) => {
            const params = [`resource_metadata="${this.provider.urls.resourceMetadata.href}"`];
            if (error) params.unshift(`error="${error}"`, `error_description="${description}"`);
            res.setHeader('WWW-Authenticate', `Bearer ${params.join(', ')}`);
            return new UnauthorizedException({ message: description, code: error || 'authentication_required' });
        };
        if (!token) throw reject('', 'Authentication required: connect this MCP client with OAuth');
        if (req.headers['x-api-key'] || token.startsWith('lqk_')) throw reject('invalid_token', 'API keys are not accepted by the MCP endpoint. Connect with OAuth.');
        try {
            const info = await this.provider.verifyAccessToken(token);
            const extra = info.extra as unknown as McpTokenExtra;
            // The request context is built for the default organization; McpService switches per tool call.
            const [first] = extra.organizations;
            const principal: RequestPrincipal = {
                kind: 'oauth',
                id: extra.user_id,
                organization_id: first.organization_id,
                membership_id: first.membership_id,
                oauth_grant_id: first.grant_id,
                oauth_client_name: extra.client_name,
                oauth_organizations: extra.organizations,
            };
            req.user = principal;
            req.auth = info;
            return true;
        } catch (error) {
            throw reject('invalid_token', (error as Error).message || 'Invalid token');
        }
    }
}
