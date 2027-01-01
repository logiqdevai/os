import { ApiProperty, PartialType, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { WikiPollResultsVisibility } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export const POLL_MAX_OPTIONS = 20;

export class PollOptionInputDto {
    @ApiProperty({ required: false, description: 'ID of an existing option to keep or rename (UUID), on update. Omit for a new option.' })
    @IsOptional()
    @IsUUID()
    id?: string;

    @ApiProperty({ example: 'Thursday 10:00', description: 'Option label (1 to 200 characters). Labels must be unique within the poll, ignoring case.' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    label: string;
}

export class CreatePollDto {
    @ApiProperty({ example: 'When should we hold the team offsite?', description: 'The poll question (1 to 300 characters).' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    question: string;

    @ApiProperty({ required: false, description: 'Optional context shown under the question (up to 2,000 characters).' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ type: [PollOptionInputDto], description: `2 to ${POLL_MAX_OPTIONS} options, in display order. On update, replaces the whole list.` })
    @IsArray()
    @ArrayMinSize(2)
    @ArrayMaxSize(POLL_MAX_OPTIONS)
    @ValidateNested({ each: true })
    @Type(() => PollOptionInputDto)
    options: PollOptionInputDto[];

    @ApiProperty({ required: false, description: 'Voters may pick more than one option. Defaults to `false`. Locked after the first vote.' })
    @IsOptional()
    @IsBoolean()
    allow_multiple?: boolean;

    @ApiProperty({ required: false, description: 'Most options a voter may pick when `allow_multiple` is `true` (2 to 20, at most the number of options). Omit or `null` for no limit.' })
    @IsOptional()
    @IsInt()
    @Min(2)
    @Max(POLL_MAX_OPTIONS)
    max_choices?: number | null;

    @ApiProperty({ required: false, description: 'Hide voter names from everyone, including exports. Defaults to `false`. Locked after the first vote.' })
    @IsOptional()
    @IsBoolean()
    is_anonymous?: boolean;

    @ApiProperty({ required: false, enum: WikiPollResultsVisibility, description: 'Who sees the counts while the poll is open: `ALWAYS` (default), `AFTER_VOTE` (once they voted) or `AFTER_CLOSE` (only after it closes). The owner and `docs.polls.update` holders always see them.' })
    @IsOptional()
    @IsEnum(WikiPollResultsVisibility)
    results_visibility?: WikiPollResultsVisibility;

    @ApiProperty({ required: false, description: 'Voters may change or take back their vote while the poll is open. Defaults to `true`.' })
    @IsOptional()
    @IsBoolean()
    allow_vote_change?: boolean;

    @ApiProperty({ required: false, example: '2027-01-15T17:00:00Z', description: 'The poll closes by itself at this time (ISO 8601 date-time, must be in the future). `null` removes the closing time.' })
    @IsOptional()
    @IsDateString()
    closes_at?: string | null;

    @ApiProperty({ required: false, description: 'ID of the Docs space the poll belongs to (UUID), or `null` for none.' })
    @IsOptional()
    @IsUUID()
    space_id?: string | null;

    @ApiProperty({ required: false, description: 'ID of the messaging channel the poll is created from (UUID), kept for reference. Create only.' })
    @IsOptional()
    @IsUUID()
    created_in_channel_id?: string;
}

export class UpdatePollDto extends PartialType(OmitType(CreatePollDto, ['created_in_channel_id'] as const)) { }

export class VotePollDto {
    @ApiProperty({ type: [String], description: 'IDs of the chosen options (UUIDs). Exactly one for a single-choice poll; an empty list takes your vote back (when vote changes are allowed).' })
    @IsArray()
    @ArrayMaxSize(POLL_MAX_OPTIONS)
    @IsUUID('all', { each: true })
    option_ids: string[];
}

export const PollQuerySchema = BaseListQuerySchema.extend({
    status: z.enum(['OPEN', 'CLOSED']).optional().describe('`OPEN`: still accepting votes. `CLOSED`: closed by hand or past `closes_at`.'),
    space_id: z.string().uuid().optional().describe('Only polls in this space (UUID).'),
    /** Polls I created. */
    mine: boolish.describe('`true` lists only polls you created.'),
    archived: boolish.describe('`true` lists archived polls only. By default archived polls are excluded.'),
});
export type PollQuery = z.infer<typeof PollQuerySchema>;

const optionsInput = z.array(z.object({ label: z.string().min(1).max(200) })).min(2).max(POLL_MAX_OPTIONS);

/** MCP input of docs_polls_create (same rules as POST /docs/polls). */
export const CreatePollSchema = z.object({
    question: z.string().min(1).max(300),
    description: z.string().max(2000).optional(),
    options: optionsInput.describe('2–20 options in display order: [{ label }]'),
    allow_multiple: z.boolean().optional(),
    max_choices: z.number().int().min(2).max(POLL_MAX_OPTIONS).optional(),
    is_anonymous: z.boolean().optional(),
    results_visibility: z.nativeEnum(WikiPollResultsVisibility).optional().describe('ALWAYS (default), AFTER_VOTE or AFTER_CLOSE'),
    allow_vote_change: z.boolean().optional(),
    closes_at: z.string().datetime().optional(),
    space_id: z.string().uuid().optional(),
});

/** MCP input of docs_polls_update (same rules as PATCH /docs/polls/:id). */
export const UpdatePollSchema = z.object({
    id: z.string().uuid(),
    question: z.string().min(1).max(300).optional(),
    description: z.string().max(2000).optional(),
    options: z.array(z.object({ id: z.string().uuid().optional(), label: z.string().min(1).max(200) })).min(2).max(POLL_MAX_OPTIONS).optional()
        .describe('Replaces the whole list in order: include the id of each option to keep or rename, omit id for new ones. Options with votes cannot be removed.'),
    allow_multiple: z.boolean().optional(),
    max_choices: z.number().int().min(2).max(POLL_MAX_OPTIONS).nullable().optional(),
    is_anonymous: z.boolean().optional(),
    results_visibility: z.nativeEnum(WikiPollResultsVisibility).optional(),
    allow_vote_change: z.boolean().optional(),
    closes_at: z.string().datetime({ offset: true }).nullable().optional().describe('null removes the closing time.'),
    space_id: z.string().uuid().nullable().optional(),
});

export const VotePollSchema = z.object({
    id: z.string().uuid(),
    option_ids: z.array(z.string().uuid()).max(POLL_MAX_OPTIONS).describe('Option ids from docs_polls_get; [] takes the vote back'),
});
