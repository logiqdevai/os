import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { AccessChannel as DbAccessChannel, ApiCallStatus, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import type { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { cleanClientName, isUuid, summarizeInput } from './api-call.utils';

const statusOf = (http: number): ApiCallStatus =>
    http < 400 ? ApiCallStatus.SUCCEEDED : http === 401 || http === 403 ? ApiCallStatus.DENIED : ApiCallStatus.FAILED;

/**
 * Logs every REST request made outside the web app (OrgContext channel `api`: API keys, service account keys, user
 * tokens used from scripts) as an ApiCall row once the response is sent, including requests refused by the permission
 * check. UI requests (`X-Lq-Client: web-app`) and MCP requests (logged per tool by McpService) are skipped, and so are
 * requests that never got an organization context (public routes, failed authentication).
 */
@Injectable()
export class ApiCallLogMiddleware implements NestMiddleware {
    private readonly logger = new Logger(ApiCallLogMiddleware.name);

    constructor(private readonly prisma: PrismaService) { }

    use(req: Request, res: Response, next: NextFunction) {
        const started = Date.now();
        res.on('finish', () => {
            const r = req as Request & { org?: OrgContext; lqPermissionKeys?: string[] };
            const ctx = r.org;
            if (!ctx || ctx.channel !== 'api') return;
            const route = r.route?.path ? `${r.baseUrl ?? ''}${r.route.path}` : r.path;
            const params = (r.params ?? {}) as Record<string, string>;
            const resourceId = isUuid(params.id) ? params.id : null;
            const summary = ['GET', 'HEAD', 'OPTIONS'].includes(r.method) ? null : summarizeInput(r.body);
            const data: Prisma.ApiCallUncheckedCreateInput = {
                organization_id: ctx.organization_id,
                channel: DbAccessChannel.API,
                operation: `${r.method} ${route}`.slice(0, 200),
                http_method: r.method,
                http_status: res.statusCode,
                permission_key: r.lqPermissionKeys?.[0] ?? null,
                actor_type: ctx.actor_type === 'SERVICE_ACCOUNT' ? 'SERVICE_ACCOUNT' : 'USER',
                api_key_id: ctx.api_key_id,
                service_account_id: ctx.service_account_id,
                actor_membership_id: ctx.membership_id,
                client_name: cleanClientName(r.headers['user-agent']) ?? null,
                resource_id: resourceId,
                status: statusOf(res.statusCode),
                input_summary: summary ? (summary as Prisma.InputJsonValue) : Prisma.DbNull,
                error_code: res.statusCode >= 400 ? `http_${res.statusCode}` : null,
                duration_ms: Date.now() - started,
                ip_address: ctx.ip_address ?? r.ip ?? null,
            };
            this.prisma.apiCall.create({ data }).catch((error) => this.logger.warn(`Could not log API call: ${(error as Error).message}`));
        });
        next();
    }
}
