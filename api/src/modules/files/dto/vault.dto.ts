import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { VaultEntryType, VaultGrantSubjectType, VaultScope } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export class CreateVaultEntryDto {
    @ApiProperty({ example: 'Acme — production hosting', description: 'Name of the entry, 1–160 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name: string;

    @ApiProperty({ enum: VaultEntryType, required: false, description: 'Kind of secret: `PASSWORD`, `API_KEY`, `SSH_KEY`, `NOTE` (a secure note, kept in `secret`) or `FILE`. Defaults to `PASSWORD`.' })
    @IsOptional()
    @IsEnum(VaultEntryType)
    type?: VaultEntryType;

    @ApiProperty({ enum: VaultScope, required: false, description: 'Who the entry belongs to: `ORGANIZATION`, `CUSTOMER` (needs `company_id`) or `PROJECT` (needs `project_id`). Derived from the ids when omitted on create.' })
    @IsOptional()
    @IsEnum(VaultScope)
    scope?: VaultScope;

    @ApiProperty({ required: false, description: 'ID of the customer (CRM company) the entry belongs to (UUID).' })
    @IsOptional()
    @IsUUID()
    company_id?: string;

    @ApiProperty({ required: false, description: "ID of the CRM contact the entry belongs to (UUID). The entry also belongs to the contact's company (scope `CUSTOMER`) when the contact has one." })
    @IsOptional()
    @IsUUID()
    contact_id?: string;

    @ApiProperty({ required: false, description: 'ID of the project the entry belongs to (UUID).' })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, description: 'Login or account name, up to 255 characters. Not secret: returned in lists.' })
    @IsOptional()
    @IsString()
    @MaxLength(255)
    username?: string;

    @ApiProperty({ required: false, description: 'The secret value, up to 20,000 characters. Write-only: encrypted at rest and only returned by the reveal endpoint. Sending it on update rotates the secret.' })
    @IsOptional()
    @IsString()
    @MaxLength(20000)
    secret?: string;

    @ApiProperty({ required: false, example: 'https://hosting.example.com/login', description: 'Where the credential is used, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    url?: string;

    @ApiProperty({ required: false, description: 'Plain-text notes, up to 5000 characters. Not encrypted and returned in lists: put sensitive text in `secret` instead.' })
    @IsOptional()
    @IsString()
    @MaxLength(5000)
    notes?: string;

    @ApiProperty({ required: false, example: '2027-06-30T00:00:00.000Z', description: 'When the credential expires (ISO 8601). Entries expiring within 30 days are flagged `expiring_soon`.' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;

    @ApiProperty({ required: false, description: 'ID of the member who owns the entry (UUID). Defaults to you on create.' })
    @IsOptional()
    @IsUUID()
    owner_membership_id?: string;
}

export class UpdateVaultEntryDto extends PartialType(CreateVaultEntryDto) { }

export class RevealVaultEntryDto {
    @ApiProperty({ required: false, description: 'Why the secret is needed, up to 500 characters. Written to the access log and the audit trail.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    reason?: string;
}

export class CreateVaultGrantDto {
    @ApiProperty({ enum: VaultGrantSubjectType, description: 'Who receives access: `MEMBERSHIP` (set `membership_id`), `TEAM` (set `team_id`) or `PORTAL_USER` (set `portal_user_id`).' })
    @IsEnum(VaultGrantSubjectType)
    subject_type: VaultGrantSubjectType;

    @ApiProperty({ required: false, description: 'ID of the member to grant access to (UUID), for subject type `MEMBERSHIP`.' })
    @IsOptional()
    @IsUUID()
    membership_id?: string;

    @ApiProperty({ required: false, description: 'ID of the team to grant access to (UUID), for subject type `TEAM`. Every current team member gets access.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: "User ID of an active Customer Portal user of the entry's customer (UUID), for subject type `PORTAL_USER`. Only for entries that belong to a customer." })
    @IsOptional()
    @IsUUID()
    portal_user_id?: string;

    @ApiProperty({ required: false, description: 'Whether the subject may reveal the secret. Defaults to `false` (metadata only).' })
    @IsOptional()
    @IsBoolean()
    can_reveal?: boolean;

    @ApiProperty({ required: false, description: 'Whether the subject may manage the entry without `documents.vault.manage`: edit, rotate and delete it, read its access log and manage its grants. Defaults to `false`; always `false` for portal users.' })
    @IsOptional()
    @IsBoolean()
    can_manage?: boolean;

    @ApiProperty({ required: false, example: '2027-03-31T23:59:59.000Z', description: 'When the grant stops giving access (ISO 8601). Omit for a grant without end date.' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;
}

export const VaultQuerySchema = BaseListQuerySchema.extend({
    scope: z.nativeEnum(VaultScope).optional().describe('Only entries with this scope: `ORGANIZATION`, `CUSTOMER` or `PROJECT`.'),
    type: z.nativeEnum(VaultEntryType).optional().describe('Only entries of this type: `PASSWORD`, `API_KEY`, `SSH_KEY`, `NOTE` or `FILE`.'),
    company_id: z.string().uuid().optional().describe('Only entries of this customer (CRM company ID, UUID).'),
    project_id: z.string().uuid().optional().describe('Only entries of this project (UUID).'),
    contact_id: z.string().uuid().optional().describe('Only entries of this CRM contact (UUID).'),
    /** Expired or expiring within 30 days. */
    expiring: boolish.describe('`true` returns only entries already expired or expiring within 30 days.'),
    archived: boolish.describe('`true` lists archived entries instead of live ones. Defaults to `false`.'),
});
export type VaultQuery = z.infer<typeof VaultQuerySchema>;

export const CreateVaultEntrySchema = z.object({
    name: z.string().min(1).max(160),
    type: z.nativeEnum(VaultEntryType).optional(),
    scope: z.nativeEnum(VaultScope).optional(),
    company_id: z.string().uuid().optional(),
    contact_id: z.string().uuid().optional().describe("CRM contact the entry belongs to; the contact's company becomes the customer"),
    project_id: z.string().uuid().optional(),
    username: z.string().max(255).optional(),
    secret: z.string().max(20000).optional(),
    url: z.string().max(2000).optional(),
    notes: z.string().max(5000).optional(),
    expires_at: z.string().datetime().optional(),
    owner_membership_id: z.string().uuid().optional(),
});

/** MCP twin of UpdateVaultEntryDto (sending `secret` rotates it). */
export const UpdateVaultEntrySchema = CreateVaultEntrySchema.partial();

/** MCP twin of CreateVaultGrantDto. */
export const CreateVaultGrantSchema = z.object({
    subject_type: z.nativeEnum(VaultGrantSubjectType).describe('Who receives access: `MEMBERSHIP` (set `membership_id`), `TEAM` (set `team_id`) or `PORTAL_USER` (set `portal_user_id`).'),
    membership_id: z.string().uuid().optional().describe('Member to grant access to.'),
    team_id: z.string().uuid().optional().describe('Team to grant access to.'),
    portal_user_id: z.string().uuid().optional().describe("Customer Portal user of the entry's customer."),
    can_reveal: z.boolean().optional().describe('Whether the subject may reveal the secret. Defaults to `false`.'),
    can_manage: z.boolean().optional().describe('Whether the subject may manage the entry (edit, rotate, delete, access log, grants). Defaults to `false`.'),
    expires_at: z.string().datetime().optional().describe('When the grant stops giving access (ISO 8601).'),
});
