import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { CrmForecastCategory } from 'generated/prisma';
import { z } from 'zod';

export class PipelineStageInputDto {
    @ApiProperty({ required: false, description: 'ID of an existing stage of this pipeline to keep. Omit to add a new stage.' }) @IsOptional() @IsUUID() id?: string;
    @ApiProperty({ description: 'Stage name (1–80 characters).', example: 'Proposal' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiProperty({ minimum: 0, maximum: 100, description: 'Win probability in percent, used for weighted values. Forced to 100 on the won stage and 0 on the lost stage.' }) @IsInt() @Min(0) @Max(100) probability: number;
    @ApiProperty({ enum: CrmForecastCategory, required: false, description: 'Forecast category of deals in this stage. When omitted it follows the probability: 80+ `COMMIT`, 40+ `BEST_CASE`, otherwise `PIPELINE`. Won and lost stages always use `CLOSED_WON` / `CLOSED_LOST`.' }) @IsOptional() @IsEnum(CrmForecastCategory) forecast_category?: CrmForecastCategory;
    @ApiProperty({ required: false, description: 'Marks the won stage. A pipeline has exactly one.' }) @IsOptional() @IsBoolean() is_won?: boolean;
    @ApiProperty({ required: false, description: 'Marks the lost stage. A pipeline has exactly one; moving a deal there needs a loss reason.' }) @IsOptional() @IsBoolean() is_lost?: boolean;
    @ApiProperty({ required: false, description: 'Days a deal may sit in this stage before it is flagged `is_stale` on the board (1–365). Omit for no limit.' }) @IsOptional() @IsInt() @Min(1) @Max(365) stale_after_days?: number;
    @ApiProperty({ required: false, description: 'Color tone: `neutral`, `info`, `success`, `warning`, `danger` or `violet`. Defaults to `success` for won, `danger` for lost and `neutral` otherwise.' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
}

export class CreatePipelineDto {
    @ApiProperty({ example: 'Retainers', description: 'Pipeline name (1–80 characters).' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiProperty({ required: false, description: 'Short description, up to 500 characters.' }) @IsOptional() @IsString() @MaxLength(500) description?: string;
    @ApiProperty({ required: false, description: "ISO 4217 currency code for deal values in this pipeline. Defaults to the organization's currency.", example: 'EUR' }) @IsOptional() @IsString() @Length(3, 3) currency?: string;
    @ApiProperty({ required: false, description: 'Team the pipeline belongs to.' }) @IsOptional() @IsUUID() team_id?: string;
    @ApiProperty({ required: false, description: 'Make this the default pipeline, used when a deal is created without `pipeline_id`. The previous default loses the flag.' }) @IsOptional() @IsBoolean() is_default?: boolean;
    @ApiProperty({ required: false, default: true, description: 'When a proposal linked to a deal in this pipeline is accepted, move the deal to the won stage. Default `true`.' }) @IsOptional() @IsBoolean() win_on_proposal_accept?: boolean;
    @ApiProperty({ required: false, default: true, description: 'When a deal is won because its proposal was accepted, make a prospect company a customer. Default `true`; has no effect while `win_on_proposal_accept` is `false`.' }) @IsOptional() @IsBoolean() customer_on_proposal_accept?: boolean;
    @ApiProperty({ type: [PipelineStageInputDto], required: false, description: 'Ordered stages, with exactly one won stage, one lost stage and at least one open stage. Defaults to the eight standard stages (New Opportunity to Closed Lost). On update, sending stages replaces the stage list.' })
    @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => PipelineStageInputDto)
    stages?: PipelineStageInputDto[];
}

export class UpdatePipelineDto extends PartialType(CreatePipelineDto) { }

export class ReplaceStagesDto {
    @ApiProperty({ type: [PipelineStageInputDto], description: 'The complete ordered stage list (at least 3): exactly one won stage, one lost stage and at least one open stage. Existing stages are matched by `id`; stages left out are deleted.' })
    @IsArray() @ArrayMinSize(3) @ValidateNested({ each: true }) @Type(() => PipelineStageInputDto)
    stages: PipelineStageInputDto[];
}

export const PipelineStageInputSchema = z.object({
    id: z.string().uuid().optional(),
    name: z.string().min(1).max(80),
    probability: z.number().int().min(0).max(100),
    forecast_category: z.nativeEnum(CrmForecastCategory).optional(),
    is_won: z.boolean().optional(),
    is_lost: z.boolean().optional(),
    stale_after_days: z.number().int().min(1).max(365).optional(),
    color: z.string().max(20).optional(),
});
export const CreatePipelineSchema = z.object({
    name: z.string().min(1).max(80),
    description: z.string().max(500).optional(),
    currency: z.string().length(3).optional(),
    team_id: z.string().uuid().optional(),
    is_default: z.boolean().optional(),
    win_on_proposal_accept: z.boolean().optional().describe('Accepting a linked proposal moves the deal to won (default true)'),
    customer_on_proposal_accept: z.boolean().optional().describe('A deal won by proposal acceptance makes a prospect company a customer (default true)'),
    stages: z.array(PipelineStageInputSchema).optional(),
});
export const UpdatePipelineSchema = CreatePipelineSchema.partial();
export const ReplaceStagesSchema = z.object({
    stages: z.array(PipelineStageInputSchema).min(3).describe('The complete ordered stage list: exactly one won stage, one lost stage and at least one open stage. Existing stages are matched by id; stages left out are deleted.'),
});
