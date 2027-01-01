import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUrl, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { InboundWebhookAuthScheme, InboundWebhookStatus, OutboundWebhookStatus, WebhookDeliveryStatus } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema } from '@/shared/utils/pagination/pagination.utils';

export class CreateOutboundWebhookDto {
    @ApiProperty({ example: 'Data warehouse', description: 'Display name of the endpoint.' }) @IsString() @MinLength(1) @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'What the endpoint is used for.' }) @IsOptional() @IsString() @MaxLength(1000)
    description?: string;

    @ApiProperty({ example: 'https://example.com/hooks/logiqdev', description: 'URL that receives the `POST` requests (http or https). Private and internal addresses are refused.' }) @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] }) @MaxLength(2000)
    url: string;

    @ApiProperty({ type: [String], example: ['crm.deal.won', 'tasks.*'], description: 'Event keys, prefix wildcards (`crm.*`) or `*`' })
    @IsArray() @ArrayMaxSize(200) @IsString({ each: true })
    subscribed_events: string[];

    @ApiProperty({ required: false, example: { 'x-api-key': 'abc123' }, description: 'Static headers added to every delivery, e.g. a token your receiver expects.' }) @IsOptional() @IsObject()
    headers?: Record<string, string>;

    @ApiProperty({ required: false, example: '2026-12-01', description: 'Free-form version label sent as the `x-logiqdev-api-version` header.' }) @IsOptional() @IsString() @MaxLength(20)
    api_version?: string;

    @ApiProperty({ required: false, default: 5, description: 'Total delivery attempts per event, including the first (1–20). After the last failed attempt the delivery is dead-lettered.' }) @IsOptional() @IsInt() @Min(1) @Max(20)
    max_attempts?: number;

    @ApiProperty({ required: false, default: 60, description: 'Delay before the first retry in seconds (5–86400); it doubles with each attempt, up to 6 hours.' }) @IsOptional() @IsInt() @Min(5) @Max(86400)
    retry_backoff_seconds?: number;

    @ApiProperty({ required: false, default: 10, description: 'Seconds to wait for a response before the attempt counts as failed (1–30).' }) @IsOptional() @IsInt() @Min(1) @Max(30)
    timeout_seconds?: number;

    @ApiProperty({ required: false, nullable: true, default: 50, description: 'Consecutive failed attempts after which the endpoint is set to `DISABLED` (1–10000). `null` never disables it.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(10000)
    disable_after_failures?: number | null;
}

export class UpdateOutboundWebhookDto extends PartialType(CreateOutboundWebhookDto) { }

export class CreateInboundWebhookDto {
    @ApiProperty({ example: 'Typeform leads', description: 'Display name of the endpoint.' }) @IsString() @MinLength(1) @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'What the endpoint is used for.' }) @IsOptional() @IsString() @MaxLength(1000)
    description?: string;

    @ApiProperty({ required: false, description: 'URL slug, unique across the platform: 3–61 lowercase letters, digits or dashes. Generated from the name when omitted. Cannot be changed later.', example: 'typeform-leads' })
    @IsOptional() @Matches(/^[a-z0-9][a-z0-9-]{2,60}$/, { message: 'slug: 3–61 lowercase letters, digits or dashes' })
    slug?: string;

    @ApiProperty({ enum: InboundWebhookAuthScheme, required: false, default: InboundWebhookAuthScheme.HMAC_SHA256, description: 'How callers authenticate with the secret: `HMAC_SHA256` signature of the raw body, `BEARER_TOKEN`, HTTP `BASIC` (secret as password) or `NONE`.' }) @IsOptional() @IsEnum(InboundWebhookAuthScheme)
    auth_scheme?: InboundWebhookAuthScheme;

    @ApiProperty({ required: false, example: 'x-signature', description: 'Header that carries the signature or token. Defaults to `x-signature` for `HMAC_SHA256` and `authorization` for `BEARER_TOKEN`.' }) @IsOptional() @IsString() @MaxLength(100)
    signature_header?: string;

    @ApiProperty({ required: false, nullable: true, description: 'Workflow (UUID) started by every accepted call, whatever its trigger. Linking needs `automation.rules.update`.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID()
    rule_id?: string | null;

    @ApiProperty({ required: false, type: [String], example: ['203.0.113.0/24'], description: 'IPv4 addresses or CIDR ranges allowed to call the endpoint. Empty allows any address.' }) @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true })
    allowed_ip_ranges?: string[];

    @ApiProperty({ required: false, nullable: true, description: 'Maximum accepted calls per minute (1–10000); more answer `429`. Defaults to 120.' }) @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(1) @Max(10000)
    rate_limit_per_minute?: number | null;
}

export class UpdateInboundWebhookDto extends PartialType(CreateInboundWebhookDto) {
    @ApiProperty({ enum: [InboundWebhookStatus.ACTIVE, InboundWebhookStatus.PAUSED], required: false, description: '`PAUSED` answers `503` to callers until set back to `ACTIVE`. Use the revoke endpoint to turn it off for good.' }) @IsOptional() @IsEnum(InboundWebhookStatus)
    status?: InboundWebhookStatus;
}

export const DeliveryQuerySchema = BaseListQuerySchema.extend({
    webhook_id: z.string().uuid().optional().describe('Only deliveries to this outbound endpoint.'),
    status: z.nativeEnum(WebhookDeliveryStatus).optional().describe('Only deliveries in this status.'),
    event_key: z.string().optional().describe('Only deliveries of this event key (exact match).'),
});
export type DeliveryQuery = z.infer<typeof DeliveryQuerySchema>;

export const OutboundQuerySchema = BaseListQuerySchema.extend({ status: z.nativeEnum(OutboundWebhookStatus).optional().describe('Only endpoints in this status. `DISABLED` endpoints were turned off after repeated failures.') });
export type OutboundQuery = z.infer<typeof OutboundQuerySchema>;

/** MCP input for editing an inbound endpoint (same fields as UpdateInboundWebhookDto; the slug never changes). */
export const UpdateInboundWebhookSchema = z.object({
    id: z.string().uuid(),
    name: z.string().min(1).max(120).optional(),
    description: z.string().max(1000).optional(),
    auth_scheme: z.nativeEnum(InboundWebhookAuthScheme).optional(),
    signature_header: z.string().max(100).optional(),
    rule_id: z.string().uuid().nullable().optional(),
    allowed_ip_ranges: z.array(z.string().max(60)).max(50).optional(),
    rate_limit_per_minute: z.number().int().min(1).max(10000).nullable().optional(),
    status: z.enum([InboundWebhookStatus.ACTIVE, InboundWebhookStatus.PAUSED]).optional(),
});

/** MCP input for creating an inbound endpoint (same fields and limits as CreateInboundWebhookDto). */
export const CreateInboundWebhookSchema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(1000).optional(),
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{2,60}$/, 'slug: 3–61 lowercase letters, digits or dashes').optional().describe('Generated from the name when omitted; cannot change later'),
    auth_scheme: z.nativeEnum(InboundWebhookAuthScheme).optional().describe('HMAC_SHA256 (default), BEARER_TOKEN, BASIC or NONE'),
    signature_header: z.string().max(100).optional(),
    rule_id: z.string().uuid().nullable().optional().describe('Workflow started by every accepted call; linking needs automation.rules.update'),
    allowed_ip_ranges: z.array(z.string().max(60)).max(50).optional(),
    rate_limit_per_minute: z.number().int().min(1).max(10000).nullable().optional(),
});

/** MCP input for outbound endpoints(same fields and limits as CreateOutboundWebhookDto). */
export const CreateOutboundWebhookSchema = z.object({
    name: z.string().min(1).max(120),
    description: z.string().max(1000).optional(),
    url: z.string().url().max(2000),
    subscribed_events: z.array(z.string().max(200)).max(200).describe('Event keys, prefix wildcards (`crm.*`) or `*`'),
    headers: z.record(z.string(), z.string()).optional(),
    api_version: z.string().max(20).optional(),
    max_attempts: z.number().int().min(1).max(20).optional(),
    retry_backoff_seconds: z.number().int().min(5).max(86400).optional(),
    timeout_seconds: z.number().int().min(1).max(30).optional(),
    disable_after_failures: z.number().int().min(1).max(10000).nullable().optional(),
});
export const UpdateOutboundWebhookSchema = CreateOutboundWebhookSchema.partial().extend({ id: z.string().uuid() });
