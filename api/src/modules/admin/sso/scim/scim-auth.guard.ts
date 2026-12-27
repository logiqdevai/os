import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AccessChannel, ApiCallStatus, Prisma, SsoConfiguration } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { cleanClientName, summarizeInput } from '@/core/api-calls/api-call.utils';
import { sha256 } from '@/shared/authorization/credentials.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { SCIM_CONTENT_TYPE, ScimError, isScimId } from './scim.utils';

/** The authenticated SCIM caller: one token of one identity provider of one organization. */
export interface ScimCaller {
    token_id: string;
    token_name: string;
    organization_id: string;
    sso_configuration: SsoConfiguration;
    /** Audit-only context (actor SYSTEM, channel api). Holds no permissions; SCIM never calls permission-checked services. */
    ctx: OrgContext;
}

export type ScimRequest = Request & { scim?: ScimCaller; scimResource?: { type: string; id: string | null } };

const statusOf = (http: number): ApiCallStatus => (http < 400 ? ApiCallStatus.SUCCEEDED : http === 401 || http === 403 ? ApiCallStatus.DENIED : ApiCallStatus.FAILED);

/**
 * Bearer-token authentication for /scim/v2 (01 §68). The token (shown once in Admin → Single sign-on) is looked up by its
 * SHA-256 hash; revoked or expired tokens are refused. Every authenticated request is logged as an ApiCall (channel API,
 * actor SYSTEM, scim_token_id) like other machine channels, once the response is sent.
 */
@Injectable()
export class ScimAuthGuard implements CanActivate {
    private readonly logger = new Logger(ScimAuthGuard.name);

    constructor(private readonly prisma: PrismaService) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest<ScimRequest>();
        const res = context.switchToHttp().getResponse<Response>();
        res.setHeader('Content-Type', SCIM_CONTENT_TYPE);
        const header = req.headers.authorization ?? '';
        const raw = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
        if (!raw) throw new ScimError(401, 'Send the SCIM token as "Authorization: Bearer <token>"');
        const token = await this.prisma.scimToken.findUnique({ where: { token_hash: sha256(raw) }, include: { sso_configuration: true } });
        const now = new Date();
        if (!token || token.revoked_at || (token.expires_at && token.expires_at <= now) || token.sso_configuration.organization_id !== token.organization_id) {
            throw new ScimError(401, 'The SCIM token is invalid, revoked or expired');
        }
        const ip = req.ip ?? null;
        if (!token.last_used_at || now.getTime() - token.last_used_at.getTime() > 60_000 || token.last_used_ip !== ip) {
            await this.prisma.scimToken.update({ where: { id: token.id }, data: { last_used_at: now, last_used_ip: ip } });
        }
        req.scim = {
            token_id: token.id,
            token_name: token.name,
            organization_id: token.organization_id,
            sso_configuration: token.sso_configuration,
            ctx: {
                organization_id: token.organization_id,
                user_id: null,
                membership_id: null,
                service_account_id: null,
                api_key_id: null,
                actor_type: 'SYSTEM',
                channel: 'api',
                ip_address: ip,
                user_agent: (req.headers['user-agent'] as string) ?? null,
                effective: { permissions: {}, modules: [] },
                can: () => false,
                scopeOf: () => null,
            },
        };
        this.logOnFinish(req, res, Date.now());
        return true;
    }

    private logOnFinish(req: ScimRequest, res: Response, started: number) {
        res.on('finish', () => {
            const caller = req.scim;
            if (!caller) return;
            const route = req.route?.path ? `${req.baseUrl ?? ''}${req.route.path}` : req.path;
            const params = (req.params ?? {}) as Record<string, string>;
            const summary = ['GET', 'HEAD'].includes(req.method) ? null : summarizeInput(req.body);
            const data: Prisma.ApiCallUncheckedCreateInput = {
                organization_id: caller.organization_id,
                channel: AccessChannel.API,
                operation: `${req.method} ${route}`.slice(0, 200),
                http_method: req.method,
                http_status: res.statusCode,
                actor_type: 'SYSTEM',
                scim_token_id: caller.token_id,
                client_name: cleanClientName(req.headers['user-agent']) ?? 'SCIM client',
                resource_type: req.scimResource?.type ?? (route.includes('/Groups') ? 'scim_group' : route.includes('/Users') ? 'scim_user' : null),
                resource_id: req.scimResource?.id ?? (isScimId(params.id) ? params.id : null),
                status: statusOf(res.statusCode),
                input_summary: summary ? (summary as Prisma.InputJsonValue) : Prisma.DbNull,
                error_code: res.statusCode >= 400 ? `http_${res.statusCode}` : null,
                duration_ms: Date.now() - started,
                ip_address: req.ip ?? null,
            };
            this.prisma.apiCall.create({ data }).catch((error) => this.logger.warn(`Could not log SCIM call: ${(error as Error).message}`));
        });
    }
}
