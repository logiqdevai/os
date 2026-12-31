import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { z } from 'zod';

/**
 * A logged-in user of the embedding app, from `LogiqSupport("identify", {...})` (13 §5).
 * With an identity secret on the channel, `user_hash` must be hex HMAC-SHA256(secret, user_id), computed on the app's server.
 */
export class WidgetIdentityDto {
    @ApiProperty({ example: 'user_123', description: "Your app's own ID for the user: stable, and not an email address." })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    user_id: string;

    @ApiProperty({ required: false, description: 'Hex HMAC-SHA256 of `user_id` with the channel identity secret, computed on your server. Required when the channel has an identity secret.' })
    @IsOptional()
    @IsString()
    @Matches(/^[0-9a-f]{64}$/i, { message: 'user_hash must be a hex SHA-256 HMAC' })
    user_hash?: string;

    @ApiProperty({ required: false, example: 'Maria Papadopoulou', description: 'Display name of the user.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    name?: string;

    @ApiProperty({ required: false, example: 'maria@example.com', description: 'Email address of the user; replies can go there.' })
    @IsOptional()
    @IsEmail()
    @MaxLength(254)
    email?: string;

    @ApiProperty({ required: false, description: 'Extra details shown to agents: a flat object of up to 50 keys and 8 KB. Strings are cut at 500 characters; nested values are stored as JSON text.', example: { plan: 'pro', account_id: 42 } })
    @IsOptional()
    @IsObject()
    attributes?: Record<string, unknown>;
}

/** First message from a website visitor (anonymous, identified by name / email, or a logged-in user of the app). */
export class StartWidgetConversationDto {
    @ApiProperty({ example: 'Hi, I cannot log in to the dashboard.', description: 'First message of the visitor. The first line becomes the subject.' })
    @IsString()
    @MinLength(1)
    @MaxLength(5000)
    body: string;

    @ApiProperty({ required: false, example: 'Maria Papadopoulou', description: 'Name of an anonymous visitor. Ignored when `identity` gives a name.' })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    name?: string;

    @ApiProperty({ required: false, example: 'maria@example.com', description: 'Email of an anonymous visitor, required when the channel asks for it or the chat is offline. Ignored when `identity` gives an email.' })
    @IsOptional()
    @IsEmail()
    @MaxLength(254)
    email?: string;

    @ApiProperty({ required: false, description: 'Page the visitor was on, shown to agents. Only origin and path are kept; query string and fragment are dropped.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    page_url?: string;

    @ApiProperty({ required: false, type: WidgetIdentityDto, description: 'The logged-in user of your app, when known.' })
    @IsOptional()
    @ValidateNested()
    @Type(() => WidgetIdentityDto)
    identity?: WidgetIdentityDto;
}

export class WidgetMessageDto {
    @ApiProperty({ description: 'Message text from the visitor.' })
    @IsString()
    @MinLength(1)
    @MaxLength(5000)
    body: string;
}

/** Resume or update the identified user's conversation (session) / update its details (conversation identity). */
export class WidgetIdentityRequestDto {
    @ApiProperty({ type: WidgetIdentityDto, description: 'The logged-in user of your app.' })
    @ValidateNested()
    @Type(() => WidgetIdentityDto)
    identity: WidgetIdentityDto;
}

export const WidgetMessagesQuerySchema = z.object({
    /** Only messages created after this ISO timestamp (incremental refresh). */
    after: z.coerce.date().optional().meta({ description: 'Only messages created after this time (ISO 8601), for incremental refresh.', example: '2026-12-31T10:15:00Z' }),
});
export type WidgetMessagesQuery = z.infer<typeof WidgetMessagesQuerySchema>;
