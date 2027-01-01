import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsEmail, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { InvitationStatus, MembershipType, ModuleKey, ScopeType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export class CreateInvitationDto {
    @ApiProperty({ type: [String], example: ['ana@agency.com'], description: 'Email addresses to invite, 1 to 50. Addresses are lowercased and duplicates are ignored.' })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(50)
    @IsEmail({}, { each: true })
    emails: string[];

    @ApiProperty({ enum: MembershipType, required: false, description: 'Kind of membership created on acceptance. Defaults to INTERNAL; EXTERNAL_COLLABORATOR and GUEST also require users.external_collaborators.manage.' })
    @IsOptional()
    @IsEnum(MembershipType)
    type?: MembershipType;

    @ApiProperty({ required: false, description: 'Role (UUID) assigned on acceptance. Must be a published, non-portal role that grants nothing you do not hold. Omit to invite without a role.' })
    @IsOptional()
    @IsUUID()
    role_id?: string;

    @ApiProperty({ enum: ScopeType, required: false, description: 'Where the role applies. Defaults to ORGANIZATION; any other scope needs scope_id. Ignored when role_id is omitted.' })
    @IsOptional()
    @IsEnum(ScopeType)
    scope_type?: ScopeType;

    @ApiProperty({ required: false, description: 'ID of the branch, team, project or customer company the role is scoped to. Required when scope_type is not ORGANIZATION.' })
    @IsOptional()
    @IsUUID()
    scope_id?: string;

    @ApiProperty({ required: false, description: 'Branch (UUID) the new member joins. Also selects the branch email connection used to send the invitation.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'Team (UUID) the new member joins.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ enum: ModuleKey, isArray: true, required: false, description: 'Modules (apps) the new member gets access to.' })
    @IsOptional()
    @IsArray()
    @IsEnum(ModuleKey, { each: true })
    modules?: ModuleKey[];

    @ApiProperty({ required: false, description: 'ISO 8601 date-time at which the access granted by this invitation ends. Must be in the future.', example: '2027-06-30T00:00:00Z' })
    @IsOptional()
    @IsDateString()
    valid_until?: string;

    @ApiProperty({ required: false, default: 7, description: 'Days until the invitation link expires, 1 to 30.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(30)
    expires_in_days?: number;

    @ApiProperty({ required: false, description: 'Personal note included in the invitation email, up to 1000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    message?: string;
}

/** POST /invitations/:id/resend — resending keeps the expiry; extending it is explicit. */
export class ResendInvitationDto {
    @ApiProperty({ required: false, minimum: 1, maximum: 30, description: 'Extend the link: it expires this many days from now (1 to 30). Omit to keep the current expiry. Required for an invitation that has already expired.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(30)
    expires_in_days?: number;
}

/** Same fields as `ResendInvitationDto` (MCP tool). */
export const ResendInvitationSchema = z.object({
    expires_in_days: z.number().int().min(1).max(30).optional().describe('New expiry in days from now (1 to 30). Omit to keep the current expiry; required for an expired invitation.'),
});

export const CreateInvitationSchema = z.object({
    emails: z.array(z.string().email()).min(1).max(50),
    type: z.nativeEnum(MembershipType).optional(),
    role_id: z.string().uuid().optional(),
    scope_type: z.nativeEnum(ScopeType).optional(),
    scope_id: z.string().uuid().optional(),
    branch_id: z.string().uuid().optional(),
    team_id: z.string().uuid().optional(),
    modules: z.array(z.nativeEnum(ModuleKey)).optional(),
    valid_until: z.string().datetime().optional(),
    expires_in_days: z.number().int().min(1).max(30).optional(),
    message: z.string().max(1000).optional(),
});

export const InvitationQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(InvitationStatus).optional().describe('Only invitations with this status. PENDING returns only unexpired invitations; EXPIRED also includes pending invitations past their expiry date.'),
});
export type InvitationQuery = z.infer<typeof InvitationQuerySchema>;
