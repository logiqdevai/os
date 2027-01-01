import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { IntegrationCategory, IntegrationMode, IntegrationProvider, IntegrationStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export class CreateIntegrationDto {
    @ApiProperty({ enum: IntegrationProvider, description: 'Provider to connect. Its category (AI, email, SMS, payments, design) follows from the provider.', example: 'OPENAI' })
    @IsEnum(IntegrationProvider)
    provider: IntegrationProvider;

    @ApiProperty({ description: 'Display name, 2 to 80 characters, unique among the connections that are not disconnected.', example: 'OpenAI production' })
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    name: string;

    @ApiProperty({ enum: IntegrationMode, required: false, description: 'LIVE or TEST credentials. Only used by providers with a test mode; defaults to LIVE and is always LIVE for other providers.' })
    @IsOptional()
    @IsEnum(IntegrationMode)
    mode?: IntegrationMode;

    @ApiProperty({ description: 'Secret fields of the provider, keyed by field key (see the providers list). Write-only and stored encrypted; every required field must be present and unknown keys are ignored.', example: { api_key: 'sk-…' } })
    @IsObject()
    secrets: Record<string, string>;

    @ApiProperty({ required: false, description: 'Non-secret settings of the provider, keyed by field key (see the providers list). Values are checked against the allowed options and formats; unknown keys are ignored.', example: { from_address: 'Agency <hello@agency.com>' } })
    @IsOptional()
    @IsObject()
    config?: Record<string, string>;

    @ApiProperty({ required: false, description: 'Restrict the connection to one branch (UUID). Omit to make it available to the whole organization.' })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: 'Make it the default connection of its category and mode. A connection also becomes the default when there is none yet.' })
    @IsOptional()
    @IsBoolean()
    make_default?: boolean;
}

export class UpdateIntegrationDto {
    @ApiProperty({ required: false, description: 'New display name, 2 to 80 characters, unique within the organization.' })
    @IsOptional()
    @IsString()
    @MinLength(2)
    @MaxLength(80)
    name?: string;

    @ApiProperty({ required: false, description: 'Configuration keys to change; merged into the stored configuration. The result must still contain every required field.' })
    @IsOptional()
    @IsObject()
    config?: Record<string, string>;

    @ApiProperty({ required: false, nullable: true, description: 'Branch to restrict the connection to (UUID), or null to make it available to the whole organization.' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsUUID()
    branch_id?: string | null;
}

export class UpdateUsageLimitsDto {
    @ApiProperty({
        description: 'The full set of limits, keyed by limit key from the provider\'s usageLimits in the providers list. A number above 0 sets a limit (USD values are rounded to cents); null or a missing key removes it.',
        example: { monthly_spend_limit_usd: 50 },
    })
    @IsObject()
    usage_limits: Record<string, number | null>;
}

export class ReplaceSecretsDto {
    @ApiProperty({ description: 'New secret values keyed by field key. Send only the fields you replace; the others keep their stored values.' })
    @IsObject()
    secrets: Record<string, string>;
}

/** Same fields as `UpdateIntegrationDto` (MCP tools). Secrets are never accepted here. */
export const UpdateIntegrationSchema = z.object({
    name: z.string().min(2).max(80).optional().describe('New display name, unique within the organization.'),
    config: z.record(z.string(), z.string()).optional().describe('Non-secret configuration keys to change (see organizations_integrations_providers_list); merged into the stored configuration.'),
    branch_id: z.string().uuid().nullable().optional().describe('Branch to restrict the connection to, or null for the whole organization.'),
});

/** Same fields as `UpdateUsageLimitsDto` (MCP tools). */
export const UpdateUsageLimitsSchema = z.object({
    usage_limits: z.record(z.string(), z.number().nullable()).describe('The full set of limits keyed by the provider\'s usageLimits keys (e.g. monthly_spend_limit_usd). A number above 0 sets a limit; null or a missing key removes it.'),
});

export const IntegrationQuerySchema = BaseListQuerySchema.extend({
    category: z.nativeEnum(IntegrationCategory).optional().describe('Only connections of this category.'),
    provider: z.nativeEnum(IntegrationProvider).optional().describe('Only connections of this provider.'),
    status: z.nativeEnum(IntegrationStatus).optional().describe('Only connections with this status. Filtering by DISCONNECTED shows disconnected connections.'),
    include_disconnected: z.preprocess((v) => v === 'true', z.boolean()).optional().describe('true to include disconnected connections. By default they are hidden unless status is given.'),
});
export type IntegrationQuery = z.infer<typeof IntegrationQuerySchema>;
