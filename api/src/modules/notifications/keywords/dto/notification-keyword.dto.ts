import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { z } from 'zod';

/** 14 §6, 12 §32 — one keyword subscription of the caller. */
export class CreateNotificationKeywordDto {
    @ApiProperty({ example: 'invoice', description: 'Word or phrase (2–60 characters)' }) @IsString() @MinLength(2) @MaxLength(60) keyword: string;
    @ApiPropertyOptional({ default: true, description: 'Match only whole words ("plan" does not match "planning")' }) @IsOptional() @IsBoolean() match_whole_word?: boolean;
    @ApiPropertyOptional({ default: false, description: 'Match upper and lower case exactly.' }) @IsOptional() @IsBoolean() case_sensitive?: boolean;
    @ApiPropertyOptional({ default: true, description: '`false` turns the keyword off until you turn it on again.' }) @IsOptional() @IsBoolean() is_enabled?: boolean;
    @ApiPropertyOptional({ nullable: true, description: 'Pause matching until this time ("disable temporarily"); null resumes' })
    @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() disabled_until?: string | null;
}

export class UpdateNotificationKeywordDto extends PartialType(CreateNotificationKeywordDto) { }

/** Zod twins for MCP tools. */
export const CreateNotificationKeywordSchema = z.object({
    keyword: z.string().trim().min(2).max(60),
    match_whole_word: z.boolean().optional(),
    case_sensitive: z.boolean().optional(),
    is_enabled: z.boolean().optional(),
    disabled_until: z.string().datetime().nullable().optional(),
});
export const UpdateNotificationKeywordSchema = CreateNotificationKeywordSchema.partial().extend({ id: z.string().uuid() });
