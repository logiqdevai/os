import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthorizationService } from '../authorization.service';
import { PERMISSIONS_METADATA, PUBLIC_METADATA } from '../decorators/require-permission.decorator';
import { AccessChannel, RequestPrincipal, WEB_APP_CLIENT_HEADER, WEB_APP_CLIENT_VALUE } from '../interfaces/org-context.interface';
import { AuditService } from '@/shared/audit/audit.service';
import { MfaRequirementService } from '../mfa-requirement.service';
import { PermissionRequirement } from '../interfaces/require-permission.interface';

/**
 * Organization permission guard. Order: JwtGuard → PermissionsGuard.
 * Default deny: an organization endpoint without @RequirePermission / @RequireAnyPermission / @RequireOrgMember is rejected.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
    private readonly logger = new Logger(PermissionsGuard.name);

    constructor(
        private readonly reflector: Reflector,
        private readonly authorization: AuthorizationService,
        private readonly audit: AuditService,
        private readonly mfa: MfaRequirementService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const requirement = this.reflector.getAllAndOverride<PermissionRequirement>(PERMISSIONS_METADATA, [context.getHandler(), context.getClass()]);

        if (!requirement) {
            // @Public() routes declare no permission on purpose (logos, signing links, inbound hooks): JwtGuard already let them through.
            if (this.reflector.getAllAndOverride<boolean>(PUBLIC_METADATA, [context.getHandler(), context.getClass()])) return true;
            this.logger.error(`No permission declared on ${context.getClass().name}.${context.getHandler().name}`);
            throw new ForbiddenException({ message: 'Endpoint has no permission declared', code: 'permission_not_declared' });
        }

        const principal: RequestPrincipal = request.user;
        const header = request.headers['x-organization-id'];
        // A user token counts as `ui` only when the Logiqdev app sent it; the same token used from curl or a script is `api`.
        const fromWebApp = principal?.kind === 'user' && request.headers[WEB_APP_CLIENT_HEADER] === WEB_APP_CLIENT_VALUE;
        const channel: AccessChannel = request.lqChannel ?? (fromWebApp ? 'ui' : 'api');

        const ctx = request.org ?? (await this.authorization.buildContext(principal, typeof header === 'string' && header ? header : null, channel, {
            ip_address: request.ip ?? null,
            user_agent: request.headers['user-agent'] ?? null,
        }));
        request.org = ctx;

        // 01 §74: a person the security policy requires to use MFA works only after enrolling (the app shows the
        // enrolment screen; /auth/* self-service endpoints stay open). API keys and service accounts are exempt.
        if (principal?.kind === 'user' && ctx.user_id && (await this.mfa.mustEnroll(ctx.user_id, ctx.organization_id, Object.keys(ctx.effective.permissions)))) {
            throw new ForbiddenException({ message: 'Your organization requires two-step verification. Set it up to continue.', code: 'mfa_enrollment_required' });
        }

        if (requirement.mode === 'member') return true;
        // The first required key is stored on the REST activity log row (ApiCallLogMiddleware).
        request.lqPermissionKeys = requirement.keys;

        const ok = requirement.mode === 'all' ? requirement.keys.every((k) => ctx.can(k)) : requirement.keys.some((k) => ctx.can(k));
        if (ok) return true;

        const missing = requirement.keys.filter((k) => !ctx.can(k));
        this.audit.recordDenied(ctx, missing, `${request.method} ${request.route?.path ?? request.url}`);
        throw new ForbiddenException({
            message: `You do not have permission to do this (${missing.join(requirement.mode === 'all' ? ', ' : ' or ')})`,
            code: 'permission_denied',
            permissions: missing,
        });
    }
}
