import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ScopeType, ServiceAccountStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

class ServiceAccountFieldsDto {
    @ApiProperty({ example: 'Support triage agent', description: 'Name of the service account, 2–80 characters. Must be unique in the organization.' })
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    name: string;

    @ApiProperty({ required: false, example: 'Classifies new tickets and drafts replies', description: 'What the account is used for, up to 500 characters. Helps reviewers decide whether it still needs its access.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    purpose?: string;

    @ApiProperty({ required: false, example: '2027-12-31T23:59:59Z', description: 'When the account expires (ISO 8601). Must be in the future when creating. Omit for no expiry.' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;

    @ApiProperty({ required: false, description: 'Membership ID of the member responsible for the account. Defaults to you when creating.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;
}

export class CreateServiceAccountDto extends ServiceAccountFieldsDto {
    @ApiProperty({ required: false, description: 'Role to assign right away (UUID). Omit to create the account without permissions.' })
    @IsOptional()
    @IsUUID()
    role_id?: string;

    @ApiProperty({ enum: ScopeType, required: false, description: 'Where the role applies: `ORGANIZATION` (default, whole organization), `BRANCH`, `BRANCH_HIERARCHY` (a branch and its sub-branches), `TEAM`, `PROJECT`, `CUSTOMER` or `RESOURCE`. Every type except `ORGANIZATION` needs `scope_id`.' })
    @IsOptional()
    @IsEnum(ScopeType)
    scope_type?: ScopeType;

    @ApiProperty({ required: false, description: 'ID of the branch, team, project, customer company or resource the role is limited to. Required unless `scope_type` is `ORGANIZATION`.' })
    @IsOptional()
    @IsUUID()
    scope_id?: string;
}

export class UpdateServiceAccountDto extends PartialType(ServiceAccountFieldsDto) { }

export class ServiceAccountRoleDto {
    @ApiProperty({ description: 'Role to assign (UUID). Must be published and not a customer portal role.' })
    @IsUUID()
    role_id: string;

    @ApiProperty({ enum: ScopeType, required: false, description: 'Where the role applies: `ORGANIZATION` (default, whole organization), `BRANCH`, `BRANCH_HIERARCHY` (a branch and its sub-branches), `TEAM`, `PROJECT`, `CUSTOMER` or `RESOURCE`. Every type except `ORGANIZATION` needs `scope_id`.' })
    @IsOptional()
    @IsEnum(ScopeType)
    scope_type?: ScopeType;

    @ApiProperty({ required: false, description: 'ID of the branch, team, project, customer company or resource the role is limited to. Required unless `scope_type` is `ORGANIZATION`.' })
    @IsOptional()
    @IsUUID()
    scope_id?: string;

    @ApiProperty({ required: false, example: '2027-03-31T23:59:59Z', description: 'When the assignment stops applying (ISO 8601). Omit for a permanent grant.' })
    @IsOptional()
    @IsDateString()
    valid_until?: string;
}

/** Zod twins of the DTOs above (MCP tools). */
const ServiceAccountFieldsSchema = z.object({
    name: z.string().min(2).max(80).describe('Unique in the organization.'),
    purpose: z.string().max(500).optional(),
    expires_at: z.string().datetime().optional().describe('ISO 8601; must be in the future. Omit for no expiry.'),
    owner_membership_id: z.string().uuid().optional().describe('Member responsible for the account; defaults to you when creating.'),
});
const RoleScopeFields = {
    scope_type: z.nativeEnum(ScopeType).optional().describe('ORGANIZATION (default), BRANCH, BRANCH_HIERARCHY, TEAM, PROJECT, CUSTOMER or RESOURCE. Every type except ORGANIZATION needs scope_id.'),
    scope_id: z.string().uuid().optional(),
};
export const CreateServiceAccountSchema = ServiceAccountFieldsSchema.extend({
    role_id: z.string().uuid().optional().describe('Role to assign right away. Omit to create the account without permissions.'),
    ...RoleScopeFields,
});
export const UpdateServiceAccountSchema = ServiceAccountFieldsSchema.partial();
export const ServiceAccountRoleSchema = z.object({
    role_id: z.string().uuid().describe('Published role, not a customer portal role.'),
    ...RoleScopeFields,
    valid_until: z.string().datetime().optional().describe('When the assignment stops applying (ISO 8601). Omit for a permanent grant.'),
});

export const ServiceAccountQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(ServiceAccountStatus).optional().describe('Only accounts in this status: `ACTIVE`, `SUSPENDED` or `REVOKED`.'),
});
export type ServiceAccountQuery = z.infer<typeof ServiceAccountQuerySchema>;
