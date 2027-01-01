import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { RecordEntityType } from 'generated/prisma';
import { z } from 'zod';

export class CreateTagDto {
    @ApiProperty({ example: 'Enterprise', description: 'Tag name (1–60 characters). Must be unique in the organization, compared by its slug.' }) @IsString() @MinLength(1) @MaxLength(60) name: string;
    @ApiProperty({ required: false, description: 'Color tone: `neutral` (default), `info`, `success`, `warning`, `danger` or `violet`.', example: 'info' }) @IsOptional() @IsString() @MaxLength(20) color?: string;
    @ApiProperty({ required: false, enum: RecordEntityType, isArray: true, description: 'Record types the tag can be applied to, for example `["CRM_DEAL"]`. Empty or omitted means any type.' })
    @IsOptional() @IsArray() @IsEnum(RecordEntityType, { each: true }) entity_types?: RecordEntityType[];
}

export class UpdateTagDto extends PartialType(CreateTagDto) { }

export class MergeTagDto {
    @ApiProperty({ description: 'ID of the tag that remains. Every record tagged with the merged tag gets this tag, then the merged tag is deleted.' }) @IsUUID() into_id: string;
}

export class SetTaggingsDto {
    @ApiProperty({ enum: RecordEntityType, description: 'Type of the record. Supported: `CRM_COMPANY`, `CRM_CONTACT`, `CRM_LEAD`, `CRM_DEAL` and `PROJECT`.' }) @IsEnum(RecordEntityType) entity_type: RecordEntityType;
    @ApiProperty({ description: 'ID of the record.' }) @IsUUID() entity_id: string;
    @ApiProperty({ type: [String], description: 'The complete set of tag IDs the record should have. Tags not listed are removed; send an empty array to clear all tags.' }) @IsArray() @IsUUID('4', { each: true }) tag_ids: string[];
}

export const TagQuerySchema = z.object({
    entity_type: z.nativeEnum(RecordEntityType).optional().describe('Only tags usable on this record type (tags restricted to it plus unrestricted tags).'),
    search: z.string().trim().optional().describe('Case-insensitive match on the tag name.'),
});
export type TagQuery = z.infer<typeof TagQuerySchema>;

// ---- Zod twins (MCP) ------------------------------------------------------------

export const CreateTagSchema = z.object({
    name: z.string().min(1).max(60).describe('Tag name, unique in the organization (compared by slug).'),
    color: z.string().max(20).optional().describe('neutral (default), info, success, warning, danger or violet.'),
    entity_types: z.array(z.nativeEnum(RecordEntityType)).optional().describe('Record types the tag can be applied to; empty or omitted means any type.'),
});
export const UpdateTagSchema = CreateTagSchema.partial();
export const MergeTagSchema = z.object({ into_id: z.string().uuid().describe('Tag that remains; records of the merged tag get it, then the merged tag is deleted.') });
export const SetTaggingsSchema = z.object({
    entity_type: z.nativeEnum(RecordEntityType).describe('CRM_COMPANY, CRM_CONTACT, CRM_LEAD, CRM_DEAL or PROJECT.'),
    entity_id: z.string().uuid(),
    tag_ids: z.array(z.string().uuid()).describe('The complete set of tag IDs the record should have; tags not listed are removed, [] clears all.'),
});
