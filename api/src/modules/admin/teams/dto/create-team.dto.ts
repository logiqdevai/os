import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { TeamKind } from 'generated/prisma';
import { z } from 'zod';

export class CreateTeamDto {
    @ApiProperty({ example: 'Web team', description: 'Team name, up to 120 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, example: 'Builds client websites', description: 'What the team does, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ enum: TeamKind, required: false, description: 'Kind of group: `TEAM`, `DEPARTMENT`, `BUSINESS_UNIT` or `PROJECT_TEAM`.' })
    @IsOptional()
    @IsEnum(TeamKind)
    kind?: TeamKind;

    @ApiProperty({ required: false, description: 'Prefix for the team\'s task numbers: 2 to 6 uppercase letters or digits, starting with a letter. Unique in the organization.', example: 'WEB' })
    @IsOptional()
    @Matches(/^[A-Z][A-Z0-9]{1,5}$/, { message: 'task_key must be 2–6 uppercase letters or digits, starting with a letter' })
    task_key?: string;

    @ApiProperty({ required: false, description: 'ID of the branch the team belongs to. Members who are scoped to that branch can see the team.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'ID of the parent team, for nested team structures.' })
    @IsOptional()
    @IsUUID()
    parent_team_id?: string;
}

export class UpdateTeamDto extends PartialType(CreateTeamDto) { }

export class AddTeamMemberDto {
    @ApiProperty({ description: 'ID of the member (membership) to add.' })
    @IsUUID()
    membership_id: string;

    @ApiProperty({ required: false, description: 'Free-text role of the member in the team, up to 60 characters.', example: 'Lead developer' })
    @IsOptional()
    @IsString()
    @MaxLength(60)
    team_role?: string;
}

/** Zod twin of CreateTeamDto for the MCP tool (same rules). */
export const CreateTeamSchema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(2000).optional(),
    kind: z.nativeEnum(TeamKind).optional(),
    task_key: z.string().regex(/^[A-Z][A-Z0-9]{1,5}$/).optional(),
    branch_id: z.string().uuid().optional(),
    parent_team_id: z.string().uuid().optional(),
});

/** Zod twin of UpdateTeamDto. */
export const UpdateTeamSchema = CreateTeamSchema.partial();

/** Zod twin of AddTeamMemberDto. */
export const AddTeamMemberSchema = z.object({
    membership_id: z.string().uuid().describe('ID of the member (membership) to add.'),
    team_role: z.string().max(60).optional().describe('Free-text role in the team, e.g. "Lead developer".'),
});
