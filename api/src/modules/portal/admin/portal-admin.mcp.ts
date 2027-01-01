import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { PortalAdminService } from './portal-admin.service';
import {
    EnableClientSchema,
    PortalActivityQuerySchema,
    PortalApprovalQuerySchema,
    PortalInvitationQuerySchema,
    PortalUserProjectsSchema,
    ResendPortalInvitationSchema,
    UpdateClientSettingsSchema,
    UpdatePortalSettingsSchema,
    UpdatePortalUserSchema,
} from './dto/portal-admin.dto';

const M = ModuleKey.CUSTOMER_PORTAL;

/**
 * Agency-side portal administration (07): settings, clients, portal users, invitations, activity and approvals.
 * Same service methods and checks as `PortalAdminController`. Overview, client lists, invites and profile changes are in
 * `portal.mcp.ts`.
 */
@Injectable()
export class PortalAdminMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly admin: PortalAdminService,
    ) { }

    onModuleInit() {
        const company = z.object({ company_id: z.string().uuid().describe('ID of the client company (CRM company).') });
        const portalUser = z.object({ id: z.string().uuid().describe('ID of the portal user (their portal membership).') });
        const invitation = z.object({ id: z.string().uuid().describe('ID of the portal invitation.') });
        this.registry.registerMany([
            {
                name: 'portal_settings_read',
                description: 'Organization-wide portal settings: enabled, feature toggles, branding overrides, default customer role, profile change approval, welcome message, support email, custom domain, widget.',
                permission: 'portal.users.read',
                any_permissions: ['portal.users.manage', 'portal.settings.manage', 'portal.activity.read'],
                module: M,
                resource_type: 'customer_portal_settings',
                input: z.object({}),
                handler: (ctx) => this.admin.settings(ctx),
            },
            {
                name: 'portal_settings_update',
                description: 'Update the organization-wide portal settings (only the fields sent change; features merge, branding replaces). Changing custom_domain also needs organizations.domains.manage.',
                permission: 'portal.settings.manage',
                module: M,
                resource_type: 'customer_portal_settings',
                sensitive: true,
                input: UpdatePortalSettingsSchema,
                handler: (ctx, a) => this.admin.updateSettings(ctx, a),
            },
            {
                name: 'portal_clients_get',
                description: 'One client\'s portal setup: company, client settings, portal status, portal users, latest invitations, pending profile changes and active projects.',
                permission: 'portal.users.read',
                any_permissions: ['portal.users.manage', 'portal.settings.manage'],
                module: M,
                resource_type: 'crm_company',
                input: company,
                handler: (ctx, a) => this.admin.client(ctx, a.company_id),
            },
            {
                name: 'portal_clients_enable',
                description: 'Turn the portal on for a client company, optionally with a default role, welcome message and contacts to invite at once (inviting also needs portal.users.manage).',
                permission: 'portal.settings.manage',
                module: M,
                resource_type: 'crm_company',
                sensitive: true,
                input: EnableClientSchema.extend(company.shape),
                handler: (ctx, { company_id, ...dto }) => this.admin.enableClient(ctx, company_id, dto),
            },
            {
                name: 'portal_clients_disable',
                description: 'Switch the portal off for a client company. Its users keep their accounts but cannot open the portal; pending invitations are cancelled.',
                permission: 'portal.settings.manage',
                module: M,
                resource_type: 'crm_company',
                sensitive: true,
                input: company,
                handler: (ctx, a) => this.admin.disableClient(ctx, a.company_id),
            },
            {
                name: 'portal_client_settings_update',
                description: 'Set overrides for one client: feature toggles on top of the organization ones, default customer role slug and welcome message (null = portal default).',
                permission: 'portal.settings.manage',
                module: M,
                resource_type: 'crm_company',
                sensitive: true,
                input: UpdateClientSettingsSchema.extend(company.shape),
                handler: (ctx, { company_id, ...dto }) => this.admin.updateClientSettings(ctx, company_id, dto),
            },
            {
                name: 'portal_users_get',
                description: 'One portal user with profile, customer role, company, project access (empty = all customer-visible projects) and, with portal.activity.read, their latest activity.',
                permission: 'portal.users.read',
                any_permissions: ['portal.users.manage'],
                module: M,
                resource_type: 'customer_portal_membership',
                input: portalUser,
                handler: (ctx, a) => this.admin.user(ctx, a.id),
            },
            {
                name: 'portal_users_update',
                description: 'Change a portal user\'s customer role or status (ACTIVE reactivates, SUSPENDED blocks for now, DEACTIVATED ends access). Applies at once.',
                permission: 'portal.users.manage',
                module: M,
                resource_type: 'customer_portal_membership',
                sensitive: true,
                input: UpdatePortalUserSchema.extend(portalUser.shape),
                handler: (ctx, { id, ...dto }) => this.admin.updateUser(ctx, id, dto),
            },
            {
                name: 'portal_user_projects_set',
                description: 'Replace the projects a portal user can see (only the client\'s own projects). An empty list gives access to every customer-visible project of their company.',
                permission: 'portal.users.manage',
                module: M,
                resource_type: 'customer_portal_membership',
                sensitive: true,
                input: PortalUserProjectsSchema.extend(portalUser.shape),
                handler: (ctx, a) => this.admin.setUserProjects(ctx, a.id, a.project_ids),
            },
            {
                name: 'portal_roles_list',
                description: 'Customer portal roles (system templates and the organization\'s own) with the portal.* keys each grants. Use their ids as role_id when inviting or updating portal users.',
                permission: 'portal.users.read',
                any_permissions: ['portal.users.manage', 'portal.settings.manage'],
                module: M,
                resource_type: 'role',
                input: z.object({}),
                handler: (ctx) => this.admin.roles(ctx),
            },
            {
                name: 'portal_invitations_list',
                description: 'Portal invitations, newest first, with email, status (pending past expiry shows EXPIRED), role, company, inviter, expiry and send count. Filter by company_id and status.',
                permission: 'portal.users.read',
                any_permissions: ['portal.users.manage'],
                module: M,
                resource_type: 'invitation',
                input: PortalInvitationQuerySchema,
                handler: (ctx, a) => this.admin.invitationsList(ctx, a),
            },
            {
                name: 'portal_invitations_resend',
                description: 'Send a pending or expired portal invitation again with a new link (earlier links stop working). expires_in_days (1-60) extends the expiry and is required for an expired invitation.',
                permission: 'portal.users.manage',
                module: M,
                resource_type: 'invitation',
                sensitive: true,
                input: ResendPortalInvitationSchema.extend(invitation.shape),
                handler: (ctx, a) => this.admin.resend(ctx, a.id, a.expires_in_days),
            },
            {
                name: 'portal_invitations_cancel',
                description: 'Cancel a pending or expired portal invitation so its link no longer works.',
                permission: 'portal.users.manage',
                module: M,
                resource_type: 'invitation',
                sensitive: true,
                input: invitation,
                handler: (ctx, a) => this.admin.cancel(ctx, a.id),
            },
            {
                name: 'portal_activity_list',
                description: 'Feed of audit events by portal users (plus portal.* events when no company_id is given), newest first, with actor, company and a link to the related page.',
                permission: 'portal.activity.read',
                module: M,
                resource_type: 'audit_event',
                input: PortalActivityQuerySchema,
                handler: (ctx, a) => this.admin.activity(ctx, a),
            },
            {
                name: 'portal_deliverable_approvals_list',
                description: 'Customer-visible deliverables waiting for or past customer review, by due date, with project, company, approvers and latest review. state: awaiting (default), changes_requested, decided or all.',
                permission: 'projects.projects.read',
                module: M,
                resource_type: 'deliverable',
                input: PortalApprovalQuerySchema,
                handler: (ctx, a) => this.admin.approvals(ctx, a),
            },
        ]);
    }
}
