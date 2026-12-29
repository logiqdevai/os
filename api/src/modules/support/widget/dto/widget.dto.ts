import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { z } from 'zod';

/**
 * A logged-in user of the embedding app, from `LogiqSupport("identify", {...})` (13 §5).
 * With an identity secret on the channel, `user_hash` must be hex HMAC-SHA256(secret, user_id), computed on the app's server.
 */
export class WidgetIdentityDto {
    @ApiProperty({ example: 'user_123', description: "The app's own user id (stable, not an email)" })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    user_id: string;

    @ApiProperty({ required: false, description: 'hex HMAC-SHA256(identity secret, user_id). Required when the channel has an identity secret.' })
    @IsOptional()
    @IsString()
    @Matches(/^[0-9a-f]{64}$/i, { message: 'user_hash must be a hex SHA-256 HMAC' })
    user_hash?: string;

    @ApiProperty({ required: false, example: 'Maria Papadopoulou' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    name?: string;

    @ApiProperty({ required: false, example: 'maria@example.com' })
    @IsOptional()
    @IsEmail()
    @MaxLength(254)
    email?: string;

    @ApiProperty({ required: false, description: 'Extra details shown to agents (flat object, max 50 keys, 8 KB): { plan: "pro", account_id: 42 }' })
    @IsOptional()
    @IsObject()
    attributes?: Record<string, unknown>;
}

/** First message from a website visitor (anonymous, identified by name / email, or a logged-in user of the app). */
export class StartWidgetConversationDto {
    @ApiProperty({ example: 'Hi, I cannot log in to the dashboard.' })
    @IsString()
    @MinLength(1)
    @MaxLength(5000)
    body: string;

    @ApiProperty({ required: false, example: 'Maria Papadopoulou' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    name?: string;

    @ApiProperty({ required: false, example: 'maria@example.com' })
    @IsOptional()
    @IsEmail()
    @MaxLength(254)
    email?: string;

    @ApiProperty({ required: false, description: 'Page the visitor was on (shown to agents)' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    page_url?: string;

    @ApiProperty({ required: false, type: WidgetIdentityDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => WidgetIdentityDto)
    identity?: WidgetIdentityDto;
}

export class WidgetMessageDto {
    @ApiProperty()
    @IsString()
    @MinLength(1)
    @MaxLength(5000)
    body: string;
}

/** Resume or update the identified user's conversation (session) / update its details (conversation identity). */
export class WidgetIdentityRequestDto {
    @ApiProperty({ type: WidgetIdentityDto })
    @ValidateNested()
    @Type(() => WidgetIdentityDto)
    identity: WidgetIdentityDto;
}

export const WidgetMessagesQuerySchema = z.object({
    /** Only messages created after this ISO timestamp (incremental refresh). */
    after: z.coerce.date().optional(),
});
export type WidgetMessagesQuery = z.infer<typeof WidgetMessagesQuerySchema>;
