import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { OverviewService } from './overview.service';

@Injectable()
export class OverviewMcp implements OnModuleInit {
    constructor(private readonly registry: McpRegistry, private readonly overview: OverviewService) { }

    onModuleInit() {
        this.registry.register({
            name: 'organizations_admin_overview',
            description: 'One-call administration summary: member and MFA counts, pending invitations, branches and teams, roles, disabled modules, API keys / service accounts / parked MCP calls / integration errors, recent sensitive audit events and onboarding steps. Blocks you lack the permission for are null.',
            permission: 'users.members.read',
            any_permissions: ['organizations.audit.read', 'organizations.settings.manage', 'users.roles.read', 'organizations.teams.read', 'organizations.branches.read'],
            module: ModuleKey.ADMINISTRATION,
            resource_type: 'organization',
            input: z.object({}),
            handler: (ctx) => this.overview.get(ctx),
        });
    }
}
