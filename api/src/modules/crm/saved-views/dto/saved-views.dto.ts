import { ApiProperty, PartialType } from '@nestjs/swagger';
import { RecordEntityType, SavedViewVisibility } from 'generated/prisma';
import { IsBoolean, IsEnum, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CreateSavedViewDto {
    @ApiProperty({ enum: RecordEntityType, description: 'Type of records the view lists, for example `CRM_DEAL`.' }) @IsEnum(RecordEntityType) entity_type: RecordEntityType;
    @ApiProperty({ description: 'Name of the view (1–80 characters).', example: 'My open deals' }) @IsString() @MinLength(1) @MaxLength(80) name: string;
    @ApiProperty({ required: false, description: 'How the list is shown: `table`, `kanban`, `pipeline`, `list`, `timeline`, `calendar` or `forecast`.', example: 'kanban' }) @IsOptional() @IsString() @MaxLength(20) layout?: string;
    @ApiProperty({ enum: SavedViewVisibility, required: false, description: '`PERSONAL` (default) is visible only to you; `TEAM` to members of `team_id`; `ORGANIZATION` to everyone. `TEAM` and `ORGANIZATION` need `platform.saved_views.manage_shared`.' }) @IsOptional() @IsEnum(SavedViewVisibility) visibility?: SavedViewVisibility;
    @ApiProperty({ required: false, description: 'Team that sees a `TEAM` view.' }) @IsOptional() @IsUUID() team_id?: string;
    @ApiProperty({ required: false, description: 'Filter values keyed like the query parameters of the matching list endpoint, for example `{ "status": ["OPEN"], "owner": "me" }`.' }) @IsOptional() @IsObject() filters?: Record<string, unknown>;
    @ApiProperty({ required: false, description: 'Sort settings, for example `{ "order_by": "value", "order_direction": "desc" }`. Stored as given.' }) @IsOptional() @IsObject() sorting?: Record<string, unknown>;
    @ApiProperty({ required: false, description: 'Grouping settings for board and list layouts. Stored as given.' }) @IsOptional() @IsObject() grouping?: Record<string, unknown>;
    @ApiProperty({ required: false, description: 'Visible columns and their order. Stored as given.' }) @IsOptional() @IsObject() columns?: Record<string, unknown>;
    @ApiProperty({ required: false, description: 'Saved search text.' }) @IsOptional() @IsString() @MaxLength(200) search?: string;
    @ApiProperty({ required: false, description: 'Make this your default view for the entity type; your other views of that type stop being default.' }) @IsOptional() @IsBoolean() is_default?: boolean;
}

export class UpdateSavedViewDto extends PartialType(CreateSavedViewDto) { }
