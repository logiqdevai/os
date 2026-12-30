import { ApiProperty, PartialType, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { WikiPollResultsVisibility } from 'generated/prisma';
import { z } from 'zod';
import { BaseListQuerySchema, boolish } from '@/shared/utils/pagination/pagination.utils';

export const POLL_MAX_OPTIONS = 20;

export class PollOptionInputDto {
    @ApiProperty({ required: false, description: 'Existing option id (omit for a new option)' })
    @IsOptional()
    @IsUUID()
    id?: string;

    @ApiProperty({ example: 'Thursday 10:00' })
    @IsString()
    @MinLength(1)
    @MaxLength(200)
    label: string;
}

export class CreatePollDto {
    @ApiProperty({ example: 'When should we hold the team offsite?' })
    @IsString()
    @MinLength(1)
    @MaxLength(300)
    question: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ type: [PollOptionInputDto], description: `2–${POLL_MAX_OPTIONS} options, in display order` })
    @IsArray()
    @ArrayMinSize(2)
    @ArrayMaxSize(POLL_MAX_OPTIONS)
    @ValidateNested({ each: true })
    @Type(() => PollOptionInputDto)
    options: PollOptionInputDto[];

    @ApiProperty({ required: false, description: 'Voters may pick more than one option' })
    @IsOptional()
    @IsBoolean()
    allow_multiple?: boolean;

    @ApiProperty({ required: false, description: 'Most options a voter may pick when allow_multiple (empty = no limit)' })
    @IsOptional()
    @IsInt()
    @Min(2)
    @Max(POLL_MAX_OPTIONS)
    max_choices?: number | null;

    @ApiProperty({ required: false, description: 'Hide voter names from everyone (locked after the first vote)' })
    @IsOptional()
    @IsBoolean()
    is_anonymous?: boolean;

    @ApiProperty({ required: false, enum: WikiPollResultsVisibility, description: 'ALWAYS (default), AFTER_VOTE or AFTER_CLOSE' })
    @IsOptional()
    @IsEnum(WikiPollResultsVisibility)
    results_visibility?: WikiPollResultsVisibility;

    @ApiProperty({ required: false, description: 'Voters may change or take back their vote while the poll is open (default true)' })
    @IsOptional()
    @IsBoolean()
    allow_vote_change?: boolean;

    @ApiProperty({ required: false, description: 'Closes by itself at this time' })
    @IsOptional()
    @IsDateString()
    closes_at?: string | null;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsUUID()
    space_id?: string | null;

    @ApiProperty({ required: false, description: 'Messaging channel the poll is created from (the composer sends it); kept for reference' })
    @IsOptional()
    @IsUUID()
    created_in_channel_id?: string;
}

export class UpdatePollDto extends PartialType(OmitType(CreatePollDto, ['created_in_channel_id'] as const)) { }

export class VotePollDto {
    @ApiProperty({ type: [String], description: 'Option ids. One for a single-choice poll; an empty list takes the vote back (when vote changes are allowed).' })
    @IsArray()
    @ArrayMaxSize(POLL_MAX_OPTIONS)
    @IsUUID('all', { each: true })
    option_ids: string[];
}

export const PollQuerySchema = BaseListQuerySchema.extend({
    status: z.enum(['OPEN', 'CLOSED']).optional(),
    space_id: z.string().uuid().optional(),
    /** Polls I created. */
    mine: boolish,
    archived: boolish,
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

export const VotePollSchema = z.object({
    id: z.string().uuid(),
    option_ids: z.array(z.string().uuid()).max(POLL_MAX_OPTIONS).describe('Option ids from docs_polls_get; [] takes the vote back'),
});
