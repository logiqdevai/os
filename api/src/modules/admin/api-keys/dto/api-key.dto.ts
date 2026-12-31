import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsDateString, IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { ScopeType } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export class CreateApiKeyDto {
    @ApiProperty({ example: 'Zapier sync', description: 'Name that tells you where the key is used (2 to 80 characters).' })
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    name: string;

    @ApiProperty({ required: false, description: 'ID of the service account that owns the key. Omit to own the key yourself.' })
    @IsOptional()
    @IsUUID()
    service_account_id?: string;

    @ApiProperty({ type: [String], required: false, description: 'Permission keys (e.g. `crm.contacts.read`) or `prefix.*` globs (e.g. `crm.*`) that narrow what the key can do. Omit or leave empty to give the key its owner\'s full permissions.', example: ['crm.*', 'invoices.read'] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(500)
    @Matches(/^[a-z0-9_.]+(\.\*)?$|^[a-z0-9_]+\.\*$/, { each: true, message: 'each scope must be a permission key or a prefix glob like crm.*' })
    scopes?: string[];

    @ApiProperty({ enum: ScopeType, required: false, description: 'Limits the key to part of the organization. Defaults to `ORGANIZATION`; other values need `scope_id`.' })
    @IsOptional()
    @IsEnum(ScopeType)
    scope_type?: ScopeType;

    @ApiProperty({ required: false, description: 'ID of the target that `scope_type` points to: a branch (`BRANCH`, `BRANCH_HIERARCHY`), team, project, customer company (`CUSTOMER`) or resource. Required unless `scope_type` is `ORGANIZATION`.' })
    @IsOptional()
    @IsUUID()
    scope_id?: string;

    @ApiProperty({ required: false, description: 'When the key stops working (ISO 8601). Must be in the future. Omit for a key that does not expire.', example: '2027-12-31T23:59:59Z' })
    @IsOptional()
    @IsDateString()
    expires_at?: string;

    @ApiProperty({ required: false, description: 'Reminder date by which the key should be rotated (ISO 8601). The key keeps working after it.', example: '2027-06-30T00:00:00Z' })
    @IsOptional()
    @IsDateString()
    rotation_due_at?: string;

    @ApiProperty({ type: [String], required: false, description: 'IPv4 addresses or CIDR ranges the key may be used from. Omit or leave empty to allow any address.', example: ['203.0.113.10', '10.0.0.0/24'] })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @Matches(/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/, { each: true, message: 'each range must be an IPv4 address or CIDR, e.g. 10.0.0.0/24' })
    allowed_ip_ranges?: string[];
}

export const ApiKeyQuerySchema = BaseListQuerySchema.extend({
    status: z.enum(['active', 'revoked', 'expired']).optional().describe('`active`: not revoked and not expired; `revoked`: revoked by hand or by rotation; `expired`: past `expires_at` but not revoked.'),
    service_account_id: z.string().uuid().optional().describe('Only keys owned by this service account.'),
});
export type ApiKeyQuery = z.infer<typeof ApiKeyQuerySchema>;
