import { ApiProperty, PartialType, PickType, ApiSchema } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { z } from 'zod';

/** Kinds a member may create directly. DMs go through POST /messaging/dms; project/customer channels through their modules. */
export const CREATABLE_CHANNEL_KINDS = ['PUBLIC', 'PRIVATE'] as const;
export type CreatableChannelKind = (typeof CREATABLE_CHANNEL_KINDS)[number];

@ApiSchema({ name: 'MessagingCreateChannelDto' })
export class CreateChannelDto {
    @ApiProperty({ example: 'Design reviews', description: 'Channel name, 1–80 characters. The #slug (`name` in responses) is derived from it: lowercase, dashes instead of spaces. What you send is kept as `display_name`. Must contain letters or digits.' })
    @IsString()
    @MinLength(1)
    @MaxLength(80)
    name: string;

    @ApiProperty({ enum: CREATABLE_CHANNEL_KINDS, required: false, default: 'PUBLIC', description: '`PUBLIC`: discoverable, anyone with access to messaging can find and join it. `PRIVATE`: hidden, members only. Direct messages are opened with the direct-message endpoint instead.' })
    @IsOptional()
    @IsIn(CREATABLE_CHANNEL_KINDS as unknown as string[])
    kind?: CreatableChannelKind;

    @ApiProperty({ required: false, description: 'What the channel is about, shown in the channel details. Up to 1,000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;

    @ApiProperty({ required: false, description: 'Current topic, shown in the channel header. Any member can change it later. Up to 250 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(250)
    topic?: string;

    @ApiProperty({ required: false, description: 'Short statement of the channel\'s purpose. Up to 250 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(250)
    purpose?: string;

    @ApiProperty({ required: false, description: 'Organization-wide channel: every member of the organization joins automatically. Needs `messaging.channels.manage`; public and announcement channels only.' })
    @IsOptional()
    @IsBoolean()
    auto_join?: boolean;

    @ApiProperty({ required: false, description: 'Team this channel is for (UUID). All its current members are added, and the channel keeps the link.' })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: 'Project this channel is for (UUID). Its owner and active members are added, and the channel keeps the link. The project must be within your project read scope.' })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of the people to add on creation (up to 200). You are always added as the owner.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    membership_ids?: string[];

    @ApiProperty({ required: false, description: 'Create the channel end-to-end encrypted. Private channels only; needs `messaging.encryption.use` and an organization policy that allows encryption.' })
    @IsOptional()
    @IsBoolean()
    encrypted?: boolean;

    @ApiProperty({ required: false, default: true, description: 'Encrypted channels only: people added later receive the earlier conversation keys and can read the encrypted history. Default `true`.' })
    @IsOptional()
    @IsBoolean()
    share_history_with_new_members?: boolean;
}

@ApiSchema({ name: 'MessagingUpdateChannelDto' })
export class UpdateChannelDto extends PartialType(PickType(CreateChannelDto, ['name', 'description', 'topic', 'purpose', 'auto_join'] as const)) { }

export class AddChannelMembersDto {
    @ApiProperty({ required: false, type: [String], description: 'Membership IDs of internal members to add (up to 200).' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(200)
    @IsUUID('all', { each: true })
    membership_ids?: string[];

    @ApiProperty({ required: false, type: [String], description: 'User IDs of external participants (customer portal users) to add, up to 50. Needs `messaging.external_users.manage` and external access enabled on the channel.' })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(50)
    @IsUUID('all', { each: true })
    external_user_ids?: string[];
}

export class ChannelPreferencesDto {
    @ApiProperty({ required: false, description: 'Show the channel among your favorites.' })
    @IsOptional()
    @IsBoolean()
    is_favorite?: boolean;

    @ApiProperty({ required: false, nullable: true, description: 'Mute notifications until this time (ISO 8601); `null` unmutes. Use a far-future date to mute indefinitely.', example: '2027-01-15T09:00:00Z' })
    @IsOptional()
    @IsDateString()
    muted_until?: string | null;
}

export class OpenDmDto {
    @ApiProperty({ type: [String], description: 'Membership IDs of the other participants: one for a direct message, two to eight for a group conversation.' })
    @IsArray()
    @ArrayMinSize(1)
    @ArrayMaxSize(8)
    @IsUUID('all', { each: true })
    membership_ids: string[];

    @ApiProperty({ required: false, description: 'Encrypt the whole conversation end-to-end. If a conversation with these people already exists, encryption is turned on for it.' })
    @IsOptional()
    @IsBoolean()
    encrypted?: boolean;
}

/** Zod twins for the MCP tools (same rules as the DTOs). */
export const CreateChannelSchema = z.object({
    name: z.string().min(1).max(80),
    kind: z.enum(CREATABLE_CHANNEL_KINDS).optional(),
    description: z.string().max(1000).optional(),
    topic: z.string().max(250).optional(),
    purpose: z.string().max(250).optional(),
    membership_ids: z.array(z.string().uuid()).max(200).optional(),
});

export const OpenDmSchema = z.object({ membership_ids: z.array(z.string().uuid()).min(1).max(8) });

/** Zod twin of UpdateChannelDto: only the fields to change. */
export const UpdateChannelSchema = z.object({
    name: z.string().min(1).max(80).optional().describe('New name; the #slug is derived from it.'),
    description: z.string().max(1000).optional(),
    topic: z.string().max(250).optional().describe('Any member may change the topic alone; every other field needs a channel owner / admin or messaging.channels.manage.'),
    purpose: z.string().max(250).optional(),
    auto_join: z.boolean().optional().describe('Organization-wide channel (every member joins). Needs messaging.channels.manage; public channels only.'),
});

/** Zod twin of ChannelPreferencesDto. */
export const ChannelPreferencesSchema = z.object({
    is_favorite: z.boolean().optional().describe('Show the channel among my favorites.'),
    muted_until: z.string().datetime({ offset: true }).nullable().optional().describe('Mute notifications until this time; null unmutes. A far-future date mutes indefinitely.'),
});
