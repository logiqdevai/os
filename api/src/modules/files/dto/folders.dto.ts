import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { DocumentScope } from 'generated/prisma';
import { z } from 'zod';

const FOLDER_NAME = /^[^\\/:*?"<>|]+$/;

export class CreateFolderDto {
    @ApiProperty({ example: 'Contracts', description: 'Folder name (1–120 characters), unique per parent folder (case-insensitive). Cannot contain `\\ / : * ? " < > |`.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    @Matches(FOLDER_NAME, { message: 'Folder names cannot contain \\ / : * ? " < > |' })
    name: string;

    @ApiProperty({ required: false, description: 'Parent folder ID. Omit to create a top-level folder.' })
    @IsOptional()
    @IsUUID()
    parent_folder_id?: string;

    @ApiProperty({ required: false, description: 'Free-text description.' })
    @IsOptional()
    @IsString()
    @MaxLength(1000)
    description?: string;

    @ApiProperty({ enum: DocumentScope, required: false, description: "Visibility scope. Defaults to the parent's scope, then `PROJECT` or `CUSTOMER` when a project or customer is given, else `ORGANIZATION`." })
    @IsOptional()
    @IsEnum(DocumentScope)
    scope?: DocumentScope;

    @ApiProperty({ required: false, description: "Branch the folder belongs to. Defaults to the parent's branch." })
    @IsOptional()
    @IsUUID()
    branch_id?: string;

    @ApiProperty({ required: false, description: "Team the folder belongs to. Defaults to the parent's team." })
    @IsOptional()
    @IsUUID()
    team_id?: string;

    @ApiProperty({ required: false, description: "Project the folder belongs to. Defaults to the parent's project." })
    @IsOptional()
    @IsUUID()
    project_id?: string;

    @ApiProperty({ required: false, description: "Customer (CRM company) the folder belongs to. Defaults to the parent's customer." })
    @IsOptional()
    @IsUUID()
    company_id?: string;

    @ApiProperty({ required: false, description: 'Category given to documents uploaded into this folder without a category.' })
    @IsOptional()
    @IsUUID()
    default_category_id?: string;

    @ApiProperty({ required: false, description: "Whether customers can see the folder in the client portal. Defaults to the parent's setting, else `false`. New documents in the folder inherit it." })
    @IsOptional()
    @IsBoolean()
    customer_visible?: boolean;

    @ApiProperty({ required: false, description: 'Whether customers may upload files into this folder from the client portal. Defaults to `false`.' })
    @IsOptional()
    @IsBoolean()
    portal_upload_allowed?: boolean;

    @ApiProperty({ required: false, description: 'Display color (up to 30 characters), for example a hex value or a color token.', example: '#2563eb' })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    color?: string;

    @ApiProperty({ required: false, description: 'Position among sibling folders; lower values come first. Defaults to `0`, then folders sort by name.' })
    @IsOptional()
    @IsInt()
    sort_order?: number;
}

/** Scope and parent change only through `move` (path/depth are recomputed by the API). */
export class UpdateFolderDto extends PartialType(OmitType(CreateFolderDto, ['parent_folder_id', 'scope', 'branch_id', 'team_id', 'project_id', 'company_id'] as const)) { }

export class MoveFolderDto {
    @ApiProperty({ nullable: true, description: 'ID of the new parent folder, or `null` to move the folder to the top level.' })
    @IsOptional()
    @IsUUID()
    parent_folder_id: string | null;
}

export const FolderTreeQuerySchema = z.object({
    scope: z.nativeEnum(DocumentScope).optional().describe('Only folders with this visibility scope.'),
    project_id: z.string().uuid().optional().describe('Only folders of this project.'),
    company_id: z.string().uuid().optional().describe('Only folders of this customer (CRM company).'),
});
export type FolderTreeQuery = z.infer<typeof FolderTreeQuerySchema>;

export const CreateFolderSchema = z.object({
    name: z.string().min(1).max(120).regex(FOLDER_NAME).describe('Folder name, unique per parent folder (case-insensitive).'),
    parent_folder_id: z.string().uuid().optional().describe('Parent folder ID. Omit for a top-level folder.'),
    description: z.string().max(1000).optional().describe('Free-text description.'),
    scope: z.nativeEnum(DocumentScope).optional().describe("Visibility scope. Defaults to the parent's scope."),
    branch_id: z.string().uuid().optional().describe('Branch the folder belongs to.'),
    team_id: z.string().uuid().optional().describe('Team the folder belongs to.'),
    project_id: z.string().uuid().optional().describe('Project the folder belongs to.'),
    company_id: z.string().uuid().optional().describe('Customer (CRM company) the folder belongs to.'),
    default_category_id: z.string().uuid().optional().describe('Category given to documents uploaded without one.'),
    customer_visible: z.boolean().optional().describe('Whether customers can see the folder in the client portal.'),
    portal_upload_allowed: z.boolean().optional().describe('Whether customers may upload into the folder from the client portal.'),
    color: z.string().max(30).optional().describe('Display color.'),
    sort_order: z.number().int().optional().describe('Position among sibling folders; lower first.'),
});

/** MCP twin of UpdateFolderDto (parent and scope change only through `move`). */
export const UpdateFolderSchema = CreateFolderSchema.omit({ parent_folder_id: true, scope: true, branch_id: true, team_id: true, project_id: true, company_id: true }).partial();

export const MoveFolderSchema = z.object({ parent_folder_id: z.string().uuid().nullable().describe('ID of the new parent folder, or `null` for the top level.') });
