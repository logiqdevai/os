import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { WikiPermissionLevel, WikiPrincipalType, WikiSpaceKind, WikiVisibility } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export class SpaceMemberInputDto {
    @ApiProperty({ enum: WikiPrincipalType, required: false, description: 'Who gets access: `MEMBERSHIP` (default), `TEAM`, `DEPARTMENT`, `BRANCH` or `ROLE`.' })
    @IsOptional()
    @IsEnum(WikiPrincipalType)
    principal_type?: WikiPrincipalType;

    @ApiProperty({ description: 'ID of the member, team, department, branch or role (UUID).' })
    @IsUUID()
    principal_id: string;

    @ApiProperty({ enum: WikiPermissionLevel, required: false, description: 'Access level: `VIEW` (default), `COMMENT`, `EDIT` or `MANAGE`.' })
    @IsOptional()
    @IsEnum(WikiPermissionLevel)
    level?: WikiPermissionLevel;
}

export class CreateSpaceDto {
    @ApiProperty({ example: 'Engineering handbook', description: 'Name of the space (1 to 120 characters). The slug is generated from it on create.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'Short description of what the space contains (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, example: '📘', description: 'Space icon, usually a single emoji (up to 16 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(16)
    icon?: string;

    @ApiProperty({ required: false, example: 'blue', description: 'Accent color name or hex value (up to 24 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(24)
    color?: string;

    @ApiProperty({ enum: WikiSpaceKind, required: false, description: 'What the space is organised around: `DEPARTMENT`, `TEAM`, `BRANCH`, `PROJECT` or `TOPIC`.' })
    @IsOptional()
    @IsEnum(WikiSpaceKind)
    kind?: WikiSpaceKind;

    @ApiProperty({ required: false, description: 'ID of the team the space belongs to (UUID). Members whose docs scope is limited to teams see spaces of their teams.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'ID of the branch the space belongs to (UUID). Used for branch-scoped docs access.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'ID of the department the space belongs to (UUID); a department is a team of kind department.' })
    @IsOptional()
    @IsUUID()
    department_id?: string;

    @ApiProperty({ required: false, description: 'ID of the project the space belongs to (UUID), for example a project help center.' })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, description: 'Membership ID of the space owner (UUID). Defaults to you on create. The owner always has manage access.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;

    @ApiProperty({ enum: WikiVisibility, required: false, description: 'Visibility given to new pages that have no parent and no explicit visibility. `ORGANIZATION` makes them readable to everyone who can read the space.' })
    @IsOptional()
    @IsEnum(WikiVisibility)
    default_visibility?: WikiVisibility;

    @ApiProperty({ required: false, description: 'When `true`, only the owner and the members of the space can see it and its pages, whatever the page visibility.' })
    @IsOptional()
    @IsBoolean()
    is_private?: boolean;

    @ApiProperty({ required: false, description: 'Allow pages of this space to be exposed to customers (portal and help center).' })
    @IsOptional()
    @IsBoolean()
    allow_customer_visible?: boolean;

    @ApiProperty({ required: false, description: 'Position of the space in space lists (ascending).' })
    @IsOptional()
    @IsInt()
    sort_order?: number;

    @ApiProperty({ required: false, type: [SpaceMemberInputDto], description: 'Initial access entries. To change them later, use the space member endpoints.' })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => SpaceMemberInputDto)
    members?: SpaceMemberInputDto[];
}

/** Members are changed through the space member endpoints, so they are not part of an update. */
export class UpdateSpaceDto extends PartialType(OmitType(CreateSpaceDto, ['members'] as const)) { }

export const CreateSpaceSchema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(2000).optional(),
    icon: z.string().max(16).optional(),
    color: z.string().max(24).optional(),
    kind: z.nativeEnum(WikiSpaceKind).optional(),
    team_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
    department_id: z.string().uuid().optional(),
    project_id: z.string().uuid().optional(),
    owner_membership_id: z.string().uuid().optional(),
    default_visibility: z.nativeEnum(WikiVisibility).optional(),
    is_private: z.boolean().optional().describe('Only the owner and the members of the space can see it and its pages.'),
    allow_customer_visible: z.boolean().optional().describe('Allow pages of this space to be exposed to customers.'),
    sort_order: z.number().int().optional(),
    members: z.array(z.object({ principal_type: z.nativeEnum(WikiPrincipalType).optional(), principal_id: z.string().uuid(), level: z.nativeEnum(WikiPermissionLevel).optional() })).optional()
        .describe('Initial access entries: principal_type MEMBERSHIP (default), TEAM, DEPARTMENT, BRANCH or ROLE; level VIEW (default), COMMENT, EDIT or MANAGE.'),
});

/** Members are changed with the space member tools, so they are not part of an update. */
export const UpdateSpaceSchema = CreateSpaceSchema.omit({ members: true }).partial().extend({ id: z.string().uuid() });

export const SpaceQuerySchema = BaseListQuerySchema.extend({
    kind: z.nativeEnum(WikiSpaceKind).optional().describe('Only spaces of this kind.'),
    archived: boolish.describe('`true` lists archived spaces only. By default archived spaces are excluded.'),
});
export type SpaceQuery = z.infer<typeof SpaceQuerySchema>;

export const SpaceMemberSchema = z.object({
    id: z.string().uuid(),
    principal_type: z.nativeEnum(WikiPrincipalType),
    principal_id: z.string().uuid(),
    level: z.nativeEnum(WikiPermissionLevel),
});
