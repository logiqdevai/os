import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { MembershipType, ModuleKey, ScopeType } from 'generated/prisma';
import { z } from 'zod';

class MemberFieldsDto {
    @ApiProperty({ required: false, example: 'Senior developer', description: 'Job title shown on the member profile, up to 120 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    job_title?: string;

    @ApiProperty({ enum: MembershipType, required: false, description: 'Kind of membership: INTERNAL (staff), EXTERNAL_COLLABORATOR or GUEST.' })
    @IsOptional()
    @IsEnum(MembershipType)
    type?: MembershipType;

    @ApiProperty({ required: false, description: 'Default branch (UUID) preselected in navigation and for new records. Never restricts permissions.' })
    @IsOptional()
    @IsUUID()
    default_branch_id?: string;

    @ApiProperty({ required: false, description: 'Default team (UUID) preselected for new records. Never restricts permissions.' })
    @IsOptional()
    @IsUUID()
    default_team_id?: string;
}

export class UpdateMemberDto extends PartialType(MemberFieldsDto) { }

export class AssignRoleDto {
    @ApiProperty({ description: 'Role to assign (UUID): a published system or organization role, not a customer portal role.' })
    @IsUUID()
    role_id: string;

    @ApiProperty({ enum: ScopeType, required: false, default: ScopeType.ORGANIZATION, description: 'Where the role applies. ORGANIZATION covers everything; BRANCH_HIERARCHY covers a branch and its children; other scopes need scope_id.' })
    @IsOptional()
    @IsEnum(ScopeType)
    scope_type?: ScopeType;

    @ApiProperty({ required: false, description: 'ID of the branch, team, project, customer company or resource the role is limited to. Required for every scope except ORGANIZATION.' })
    @IsOptional()
    @IsUUID()
    scope_id?: string;

    @ApiProperty({ required: false, description: 'ISO 8601 date-time at which this temporary access ends. Must be in the future; omit for permanent access.', example: '2027-03-31T23:59:59Z' })
    @IsOptional()
    @IsDateString()
    valid_until?: string;

    @ApiProperty({ required: false, description: 'Why the role is assigned, up to 500 characters. Stored on the assignment and in the audit log.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    reason?: string;
}

export class MemberBranchDto {
    @ApiProperty({ description: 'Branch to add the member to (UUID).' })
    @IsUUID()
    branch_id: string;

    @ApiProperty({ required: false, description: 'Make this the member\'s primary branch; clears the flag on their other branches.' })
    @IsOptional()
    @IsBoolean()
    is_primary?: boolean;

    @ApiProperty({ required: false, description: 'When true, the member\'s access to this branch also covers its child branches.' })
    @IsOptional()
    @IsBoolean()
    include_children?: boolean;
}

export class ModuleAccessDto {
    @ApiProperty({ description: 'true enables the module for this member; false blocks it even when the organization has it enabled.' })
    @IsBoolean()
    enabled: boolean;
}

export class OffboardMemberDto {
    @ApiProperty({ required: false, description: 'Why the member is offboarded, up to 500 characters. Stored in the offboarding summary and the audit log.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    reason?: string;
}

export const ModuleKeyParam = z.nativeEnum(ModuleKey);

/** Zod twins for MCP tools (same rules as the class-validator DTOs). */
export const AssignRoleSchema = z.object({
    membership_id: z.string().uuid(),
    role_id: z.string().uuid(),
    scope_type: z.nativeEnum(ScopeType).optional(),
    scope_id: z.string().uuid().optional(),
    valid_until: z.string().datetime().optional(),
    reason: z.string().max(500).optional(),
});

export const UpdateMemberSchema = z.object({
    job_title: z.string().max(120).optional(),
    type: z.nativeEnum(MembershipType).optional().describe('INTERNAL, EXTERNAL_COLLABORATOR or GUEST. Changing to or from external types also needs users.external_collaborators.manage.'),
    default_branch_id: z.string().uuid().optional().describe('Default branch preselected in navigation; never restricts permissions.'),
    default_team_id: z.string().uuid().optional().describe('Default team preselected for new records; never restricts permissions.'),
});

export const MemberBranchSchema = z.object({
    branch_id: z.string().uuid(),
    is_primary: z.boolean().optional().describe('Make this the primary branch (clears the flag on the others).'),
    include_children: z.boolean().optional().describe('Access to this branch also covers its child branches.'),
});

export const ModuleAccessSchema = z.object({
    enabled: z.boolean().describe('true enables the module for this member; false blocks it even when the organization has it enabled.'),
});

export const OffboardMemberSchema = z.object({
    reason: z.string().max(500).optional().describe('Why the member is offboarded; stored in the offboarding summary and the audit log.'),
});
