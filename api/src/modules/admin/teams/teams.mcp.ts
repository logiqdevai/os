import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { z } from 'zod';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { TeamsService } from './teams.service';
import { AddTeamMemberSchema, CreateTeamSchema, UpdateTeamSchema } from './dto/create-team.dto';
import { TeamQuerySchema } from './dto/team-query.schema';

/** REFERENCE MCP ADAPTER — one tool per agent-useful permission, same service methods as REST. */
@Injectable()
export class TeamsMcp implements OnModuleInit {
    constructor(
        private readonly registry: McpRegistry,
        private readonly teams: TeamsService,
    ) { }

    onModuleInit() {
        this.registry.registerMany([
            {
                name: 'organizations_teams_list',
                description: 'List teams of the organization (search by name, filter by kind or branch).',
                permission: 'organizations.teams.read',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'team',
                input: TeamQuerySchema,
                handler: (ctx, args) => this.teams.findAll(ctx, args),
            },
            {
                name: 'organizations_teams_get',
                description: 'Get one team with its members.',
                permission: 'organizations.teams.read',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'team',
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.teams.findOne(ctx, args.id),
            },
            {
                name: 'organizations_teams_create',
                description: 'Create a team.',
                permission: 'organizations.teams.manage',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'team',
                input: CreateTeamSchema,
                handler: (ctx, args) => this.teams.create(ctx, args),
            },
            {
                name: 'organizations_teams_archive',
                description: 'Archive a team.',
                permission: 'organizations.teams.manage',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'team',
                sensitive: true,
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.teams.archive(ctx, args.id),
            },
            {
                name: 'organizations_teams_restore',
                description: 'Restore an archived team.',
                permission: 'organizations.teams.manage',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'team',
                sensitive: true,
                input: z.object({ id: z.string().uuid() }),
                handler: (ctx, args) => this.teams.restore(ctx, args.id),
            },
            {
                name: 'organizations_teams_update',
                description: 'Update a team (name, description, kind, task key, branch, parent team). Send only the fields to change.',
                permission: 'organizations.teams.manage',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'team',
                input: UpdateTeamSchema.extend({ id: z.string().uuid() }),
                handler: (ctx, { id, ...dto }) => this.teams.update(ctx, id, dto),
            },
            {
                name: 'organizations_teams_members_add',
                description: 'Add a member to a team with an optional free-text team_role (updates the role if already in the team). Team-scoped permissions apply immediately.',
                permission: 'organizations.teams.members.manage',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'team_member',
                sensitive: true,
                input: AddTeamMemberSchema.extend({ id: z.string().uuid().describe('ID of the team.') }),
                handler: (ctx, { id, ...dto }) => this.teams.addMember(ctx, id, dto),
            },
            {
                name: 'organizations_teams_members_remove',
                description: 'Remove a member from a team (kept in the history). Team-scoped permissions apply immediately.',
                permission: 'organizations.teams.members.manage',
                module: ModuleKey.ADMINISTRATION,
                resource_type: 'team_member',
                sensitive: true,
                input: z.object({ id: z.string().uuid().describe('ID of the team.'), membership_id: z.string().uuid().describe('ID of the member (membership) to remove.') }),
                handler: (ctx, args) => this.teams.removeMember(ctx, args.id, args.membership_id),
            },
        ]);
    }
}
