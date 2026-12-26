import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { mcpAuthRouter } from '@modelcontextprotocol/sdk/server/auth/router.js';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';
import { McpOAuthProvider } from './oauth/mcp-oauth.provider';
import { McpOAuthGuard } from './oauth/mcp-oauth.guard';
import { McpOAuthConsentService } from './oauth/mcp-oauth-consent.service';
import { McpOAuthConsentController } from './oauth/mcp-oauth-consent.controller';
import { MCP_OAUTH } from './oauth/mcp-oauth.constants';

/**
 * MCP server + its OAuth 2.1 authorization server. The official MCP SDK router serves, at the API root:
 * /.well-known/oauth-protected-resource/mcp, /.well-known/oauth-authorization-server, /register (dynamic client
 * registration), /authorize (→ the app's consent screen), /token (PKCE verified) and /revoke.
 */
@Module({
    controllers: [McpController, McpOAuthConsentController],
    providers: [McpService, McpOAuthProvider, McpOAuthGuard, McpOAuthConsentService],
    exports: [McpService, McpOAuthProvider],
})
export class McpModule implements NestModule {
    constructor(private readonly provider: McpOAuthProvider) { }

    configure(consumer: MiddlewareConsumer) {
        const router = mcpAuthRouter({
            provider: this.provider,
            issuerUrl: this.provider.urls.issuer,
            resourceServerUrl: this.provider.urls.resource,
            scopesSupported: [MCP_OAUTH.SCOPE],
            resourceName: 'Logiqdev OS',
        });
        // Nest mounts middleware under the matched path, so the router would see req.url = '/'. Give it the full URL,
        // and put the mounted value back before handing on (Express re-adds the mount path to it).
        consumer
            .apply((req: Request, res: Response, next: NextFunction) => {
                const mounted = req.url;
                req.url = req.originalUrl;
                router(req, res, (err?: unknown) => {
                    req.url = mounted;
                    next(err);
                });
            })
            .forRoutes('{*splat}');
    }
}
