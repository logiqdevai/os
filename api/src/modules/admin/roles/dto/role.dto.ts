import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { ModuleKey, PermissionEffect, RoleStatus, RoleType, ScopeType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export class RolePermissionInput {
    @ApiProperty({ example: 'crm.deals.read', description: 'Permission key from the catalog.' })
    @IsString()
    @MaxLength(120)
    key: string;

    @ApiProperty({ enum: PermissionEffect, required: false, default: PermissionEffect.ALLOW, description: '`ALLOW` grants the permission; `DENY` blocks it for holders of the role even when another role allows it.' })
    @IsOptional()
    @IsEnum(PermissionEffect)
    effect?: PermissionEffect;
}

class RoleFieldsDto {
    @ApiProperty({ example: 'Senior designer', description: 'Role name, 2 to 80 characters, unique within the organization.' })
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    name: string;

    @ApiProperty({ required: false, description: 'What the role is for, up to 500 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    description?: string;

    @ApiProperty({ enum: [RoleType.ORGANIZATION, RoleType.BRANCH, RoleType.TEAM, RoleType.PROJECT], required: false, description: 'Kind of role, which tells where it is meant to be assigned. Defaults to the template\'s type, or `ORGANIZATION`.' })
    @IsOptional()
    @IsEnum(RoleType)
    type?: RoleType;

    @ApiProperty({ enum: ScopeType, required: false, description: 'Scope suggested when the role is assigned. Defaults to the template\'s scope, or `ORGANIZATION`.' })
    @IsOptional()
    @IsEnum(ScopeType)
    default_scope?: ScopeType;

    @ApiProperty({ enum: ModuleKey, isArray: true, required: false, description: 'Modules the role is about, used for grouping and display.' })
    @IsOptional()
    @IsArray()
    @IsEnum(ModuleKey, { each: true })
    modules?: ModuleKey[];

    @ApiProperty({ type: [RolePermissionInput], required: false, description: 'Full permission set of the role; on update it replaces the current set. Up to 2000 entries. New `ALLOW` entries must be permissions you hold yourself.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(2000)
    @ValidateNested({ each: true })
    @Type(() => RolePermissionInput)
    permissions?: RolePermissionInput[];
}

export class CreateRoleDto extends RoleFieldsDto {
    @ApiProperty({ required: false, description: 'ID of a system role or custom role to clone. Its permissions, description, type, default scope and modules are used for any field you do not send.' })
    @IsOptional()
    @IsUUID()
    template_role_id?: string;
}

export class UpdateRoleDto extends PartialType(RoleFieldsDto) { }

export class PublishRoleDto {
    @ApiProperty({ required: false, description: 'What changed in this version, up to 500 characters. Shown in the version history.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    note?: string;
}

export const RoleQuerySchema = BaseListQuerySchema.extend({
    type: z.nativeEnum(RoleType).optional().describe('Only roles of this type.'),
    status: z.nativeEnum(RoleStatus).optional().describe('Only roles in this status: `DRAFT` (not yet published, grants nothing), `PUBLISHED` or `DEPRECATED`.'),
    /** `templates` = system templates only, `custom` = the organization's own roles. */
    source: z.enum(['templates', 'custom']).optional().describe('`templates` returns only system roles, `custom` only the organization\'s own roles. Omit for both.'),
    limit: z.coerce.number().int().min(1).max(200).optional().default(100).describe('Page size, 1 to 200. Defaults to 100.'),
});
export type RoleQuery = z.infer<typeof RoleQuerySchema>;

export const CreateRoleSchema = z.object({
    name: z.string().min(2).max(80),
    description: z.string().max(500).optional(),
    template_role_id: z.string().uuid().optional(),
    default_scope: z.nativeEnum(ScopeType).optional(),
    permissions: z.array(z.object({ key: z.string(), effect: z.nativeEnum(PermissionEffect).optional() })).optional(),
});

export const UpdateRoleSchema = z.object({
    id: z.string().uuid(),
    name: z.string().min(2).max(80).optional(),
    description: z.string().max(500).optional(),
    default_scope: z.nativeEnum(ScopeType).optional(),
    permissions: z.array(z.object({ key: z.string(), effect: z.nativeEnum(PermissionEffect).optional() })).optional(),
});

export const DeleteRoleSchema = z.object({
    assignments: z.array(z.object({
        assignment_id: z.string().uuid().describe('Active assignment of the role being deleted (from `GET /roles/:id/usage`).'),
        role_id: z.string().uuid().nullable().describe('Role that replaces it, at the same scope and end date; `null` removes the role from that member or service account without a replacement.'),
    })).max(1000).default([]).describe('One decision for every active assignment of the role. "Change for all" sends the same `role_id` for each.'),
    invitation_role_id: z.string().uuid().nullable().optional().describe('Required when pending invitations offer this role: the role they offer instead, or `null` to cancel them.'),
});
export type DeleteRoleInput = z.infer<typeof DeleteRoleSchema>;
