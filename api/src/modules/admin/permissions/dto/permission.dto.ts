import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ModuleKey, PermissionEffect, ScopeType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export const PermissionQuerySchema = BaseListQuerySchema.extend({
    module: z.nativeEnum(ModuleKey).optional().describe('Only permissions of this module.'),
    sensitive: boolish.describe('`true` for sensitive permissions only (high-risk actions that are audited closely), `false` to exclude them.'),
    limit: z.coerce.number().int().min(1).max(2000).optional().default(2000).describe('Page size, 1 to 2000. Defaults to 2000, which returns the whole catalog.'),
});
export type PermissionQuery = z.infer<typeof PermissionQuerySchema>;

export class CreateGrantDto {
    @ApiProperty({ description: 'ID of the member (membership) who receives the grant or deny.' })
    @IsUUID()
    membership_id: string;

    @ApiProperty({ example: 'finance.invoices.read', description: 'Permission key from the catalog.' })
    @IsString()
    @MaxLength(120)
    permission_key: string;

    @ApiProperty({ enum: PermissionEffect, description: '`ALLOW` adds the permission; `DENY` removes it even when a role allows it (deny wins).' })
    @IsEnum(PermissionEffect)
    effect: PermissionEffect;

    @ApiProperty({ enum: ScopeType, required: false, description: 'Where the grant applies. Defaults to `ORGANIZATION`. `BRANCH_HIERARCHY` covers a branch and its child branches.' })
    @IsOptional()
    @IsEnum(ScopeType)
    scope_type?: ScopeType;

    @ApiProperty({ required: false, description: 'ID of the branch, team, project, customer company or resource the grant is limited to. Required for every `scope_type` except `ORGANIZATION`.' })
    @IsOptional()
    @IsUUID()
    scope_id?: string;

    @ApiProperty({ required: false, description: 'When the grant stops applying (ISO 8601). Must be in the future. Omit for a permanent grant.', example: '2027-03-31T23:59:59Z' })
    @IsOptional()
    @IsDateString()
    valid_until?: string;

    @ApiProperty({ required: false, description: 'Why the grant was given, kept in the audit log. Up to 500 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    reason?: string;
}

export const CreateGrantSchema = z.object({
    membership_id: z.string().uuid(),
    permission_key: z.string().max(120),
    effect: z.nativeEnum(PermissionEffect),
    scope_type: z.nativeEnum(ScopeType).optional(),
    scope_id: z.string().uuid().optional(),
    valid_until: z.string().datetime().optional(),
    reason: z.string().max(500).optional(),
});

export const GrantQuerySchema = BaseListQuerySchema.extend({
    membership_id: z.string().uuid().optional().describe('Only grants of this member (membership ID).'),
    effect: z.nativeEnum(PermissionEffect).optional().describe('Only allows (`ALLOW`) or only denies (`DENY`).'),
});
export type GrantQuery = z.infer<typeof GrantQuerySchema>;

export class SimulateDto {
    @ApiProperty({ description: 'ID of the member (membership) to check.' })
    @IsUUID()
    membership_id: string;

    @ApiProperty({ example: 'crm.deals.update', description: 'Permission key to check.' })
    @IsString()
    @MaxLength(120)
    permission_key: string;

    @ApiProperty({ required: false, description: 'Also check a record that belongs to this branch against the member\'s scope.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'Also check a record that belongs to this team against the member\'s scope.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'Also check a record that belongs to this project against the member\'s scope.' })
    @IsOptional()
    @IsUUID()
    project_id?: string;
}

export const SimulateSchema = z.object({
    membership_id: z.string().uuid(),
    permission_key: z.string().max(120),
    branch_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
    project_id: z.string().uuid().optional(),
});
