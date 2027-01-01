import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { InvitationStatus, MembershipStatus, PortalProfileChangeStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export const PortalClientQuerySchema = BaseListQuerySchema.extend({
    portal: z.enum(['enabled', 'disabled', 'not_set_up', 'all']).optional().default('all').describe('Portal status filter: `enabled`, `disabled`, `not_set_up` or `all` (default).'),
});
export type PortalClientQuery = z.infer<typeof PortalClientQuerySchema>;

export const PortalUserQuerySchema = BaseListQuerySchema.extend({
    company_id: z.string().uuid().optional().describe('Only users of this client company.'),
    role_id: z.string().uuid().optional().describe('Only users with this customer role.'),
    status: z.nativeEnum(MembershipStatus).optional().describe('Only users with this membership status, such as `ACTIVE` or `SUSPENDED`.'),
});
export type PortalUserQuery = z.infer<typeof PortalUserQuerySchema>;

export const PortalInvitationQuerySchema = BaseListQuerySchema.extend({
    company_id: z.string().uuid().optional().describe('Only invitations for this client company.'),
    status: z.nativeEnum(InvitationStatus).optional().describe('Only invitations with this status. `PENDING` excludes expired ones; `EXPIRED` includes pending invitations past their expiry.'),
});
export type PortalInvitationQuery = z.infer<typeof PortalInvitationQuerySchema>;

export const ProfileChangeQuerySchema = BaseListQuerySchema.extend({
    status: z.nativeEnum(PortalProfileChangeStatus).optional().describe('Only requests with this status, such as `PENDING`.'),
    company_id: z.string().uuid().optional().describe('Only requests of this client company.'),
});
export type ProfileChangeQuery = z.infer<typeof ProfileChangeQuerySchema>;

export const PortalActivityQuerySchema = BaseListQuerySchema.extend({
    company_id: z.string().uuid().optional().describe('Only activity of the portal users of this client company.'),
});
export type PortalActivityQuery = z.infer<typeof PortalActivityQuerySchema>;

export const PortalApprovalQuerySchema = BaseListQuerySchema.extend({
    company_id: z.string().uuid().optional().describe('Only deliverables of this client company.'),
    state: z.enum(['awaiting', 'changes_requested', 'decided', 'all']).optional().default('awaiting').describe('`awaiting` (default: ready for review or submitted), `changes_requested`, `decided` (accepted or rejected) or `all`.'),
});
export type PortalApprovalQuery = z.infer<typeof PortalApprovalQuerySchema>;

export class UpdatePortalSettingsDto {
    @ApiProperty({ required: false, description: 'Turns the client portal on or off for the whole organization.' })
    @IsOptional()
    @IsBoolean()
    enabled?: boolean;

    @ApiProperty({ required: false, description: 'Portal areas to switch on or off: `projects`, `requests`, `conversations`, `documents`, `proposals`, `contracts`, `billing`, `knowledge`. Merged with the current toggles; unknown keys are ignored.', example: { billing: false } })
    @IsOptional()
    @IsObject()
    features?: Record<string, boolean>;

    @ApiProperty({ required: false, description: 'Branding overrides: `portal_name` and `primary_color`. Replaces the current overrides; empty values fall back to the organization. The logo is always the organization logo.', example: { portal_name: 'Acme Client Hub', primary_color: '#0891b2' } })
    @IsOptional()
    @IsObject()
    branding?: Record<string, string>;

    @ApiProperty({ required: false, example: 'customer-administrator', description: 'Slug of the customer role new invitees get when none is chosen.' })
    @IsOptional()
    @IsString()
    @MaxLength(80)
    default_role_slug?: string;

    @ApiProperty({ required: false, description: 'Whether changes customers propose to their profile wait for agency approval.' })
    @IsOptional()
    @IsBoolean()
    profile_changes_require_approval?: boolean;

    @ApiProperty({ required: false, nullable: true, description: 'Message shown to portal users on their dashboard, or `null`.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(2000)
    welcome_message?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Support email address shown in the portal, or `null`.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsEmail()
    support_email?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Custom domain for the portal, such as `portal.example.com`, or `null`. Changing it also needs `organizations.domains.manage`.', example: 'portal.example.com' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @Matches(/^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/, { message: 'Enter a domain like portal.example.com' })
    custom_domain?: string | null;

    @ApiProperty({ required: false, description: 'Settings of the embedded widget, such as `enabled`, `position` and `greeting`. Stored as sent, replacing the previous object.' })
    @IsOptional()
    @IsObject()
    widget_settings?: Record<string, unknown>;
}

/** A CRM contact of the client to invite (the email comes from the contact), with an optional customer role. */
export class PortalInviteeDto {
    @ApiProperty({ description: 'ID of a CRM contact of the client company; the invitation goes to its email address.' })
    @IsUUID()
    contact_id: string;

    @ApiProperty({ required: false, description: "Customer role for this person. Defaults to the client's, then the portal's default role." })
    @IsOptional()
    @IsUUID()
    role_id?: string;
}

export const PortalInviteeSchema = z.object({ contact_id: z.string().uuid(), role_id: z.string().uuid().optional() });

export class EnableClientDto {
    @ApiProperty({ required: false, description: 'Slug of the default customer role for this client.' })
    @IsOptional()
    @IsString()
    @MaxLength(80)
    default_role_slug?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Welcome message for this client, or `null` to use the portal default.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(2000)
    welcome_message?: string | null;

    @ApiProperty({ required: false, type: [PortalInviteeDto], description: 'Contacts to invite right away (up to 50). Needs `portal.users.manage`.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @ValidateNested({ each: true })
    @Type(() => PortalInviteeDto)
    invitees?: PortalInviteeDto[];

    @ApiProperty({ required: false, description: 'Personal message included in the invitation emails.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    message?: string;
}

export class UpdateClientSettingsDto {
    @ApiProperty({ required: false, description: 'Portal areas to switch on or off for this client, on top of the organization toggles.', example: { billing: false } })
    @IsOptional()
    @IsObject()
    features?: Record<string, boolean>;

    @ApiProperty({ required: false, nullable: true, description: 'Slug of the default customer role for this client, or `null` for the portal default.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(80)
    default_role_slug?: string | null;

    @ApiProperty({ required: false, nullable: true, description: 'Welcome message for this client, or `null` for the portal default.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(2000)
    welcome_message?: string | null;
}

export class CreatePortalInvitationDto {
    @ApiProperty({ description: 'ID of the client company (CRM company).' })
    @IsUUID()
    company_id: string;

    @ApiProperty({ type: [PortalInviteeDto], description: 'Contacts of the client to invite (1–50), each with an optional customer role.' })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(50)
    @ValidateNested({ each: true })
    @Type(() => PortalInviteeDto)
    invitees: PortalInviteeDto[];

    @ApiProperty({ required: false, description: 'Personal message included in the invitation emails.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    message?: string;

    @ApiProperty({ required: false, default: 14, description: 'Days the invitation link stays valid (1–60, default 14).' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(60)
    expires_in_days?: number;
}

/** POST /portal/admin/invitations/:id/resend — resending keeps the expiry; extending it is explicit. */
export class ResendPortalInvitationDto {
    @ApiProperty({ required: false, minimum: 1, maximum: 60, description: 'Extend the link: it expires this many days from now (1–60). Omit to keep the current expiry. Required for an invitation that has already expired.' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(60)
    expires_in_days?: number;
}

export class UpdatePortalUserDto {
    @ApiProperty({ required: false, description: 'New customer role (see the customer roles endpoint).' })
    @IsOptional()
    @IsUUID()
    role_id?: string;

    @ApiProperty({ required: false, enum: ['ACTIVE', 'SUSPENDED', 'DEACTIVATED'], description: '`ACTIVE` (reactivate), `SUSPENDED` (block for now) or `DEACTIVATED` (end access).' })
    @IsOptional()
    @IsEnum(MembershipStatus)
    status?: MembershipStatus;
}

export class PortalUserProjectsDto {
    @ApiProperty({ type: [String], description: 'Projects of the client the user may see (up to 500). An empty list gives access to every customer-visible project of the company.' })
    @IsArray()
    @ArrayMaxSize(500)
    @IsUUID('all', { each: true })
    project_ids: string[];
}

/** Zod twins of the DTOs above, for the MCP tools (same fields and limits). */
export const UpdatePortalSettingsSchema = z.object({
    enabled: z.boolean().optional().describe('Turn the client portal on or off for the whole organization.'),
    features: z.record(z.string(), z.boolean()).optional().describe('Portal areas to switch on or off (projects, requests, conversations, documents, proposals, contracts, billing, knowledge); merged with the current toggles.'),
    branding: z.record(z.string(), z.string()).optional().describe('Overrides portal_name and primary_color; replaces the current overrides.'),
    default_role_slug: z.string().max(80).optional().describe('Slug of the customer role new invitees get when none is chosen.'),
    profile_changes_require_approval: z.boolean().optional(),
    welcome_message: z.string().max(2000).nullable().optional(),
    support_email: z.string().email().nullable().optional(),
    custom_domain: z.string().regex(/^(?=.{3,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/).nullable().optional().describe('e.g. portal.example.com, or null. Changing it also needs organizations.domains.manage.'),
    widget_settings: z.record(z.string(), z.unknown()).optional().describe('Embedded widget settings (enabled, position, greeting); replaces the stored object.'),
});

export const EnableClientSchema = z.object({
    default_role_slug: z.string().max(80).optional().describe('Slug of the default customer role for this client.'),
    welcome_message: z.string().max(2000).nullable().optional(),
    invitees: z.array(PortalInviteeSchema).max(50).optional().describe('Contacts to invite right away. Needs portal.users.manage.'),
    message: z.string().max(2000).optional().describe('Personal message in the invitation emails.'),
});

export const UpdateClientSettingsSchema = z.object({
    features: z.record(z.string(), z.boolean()).optional().describe('Portal areas to switch on or off for this client, on top of the organization toggles.'),
    default_role_slug: z.string().max(80).nullable().optional(),
    welcome_message: z.string().max(2000).nullable().optional(),
});

export const ResendPortalInvitationSchema = z.object({
    expires_in_days: z.number().int().min(1).max(60).optional().describe('New expiry in days from now (1-60). Omit to keep the current expiry; required for an expired invitation.'),
});

export const UpdatePortalUserSchema = z.object({
    role_id: z.string().uuid().optional().describe('New customer role (see portal_roles_list).'),
    status: z.nativeEnum(MembershipStatus).optional().describe('ACTIVE (reactivate), SUSPENDED (block for now) or DEACTIVATED (end access).'),
});

export const PortalUserProjectsSchema = z.object({
    project_ids: z.array(z.string().uuid()).max(500).describe('Projects of the client the user may see. An empty list gives access to every customer-visible project of the company.'),
});

export class ReviewProfileChangeDto {
    @ApiProperty({ required: false, description: 'Note explaining the decision (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    review_note?: string;
}
