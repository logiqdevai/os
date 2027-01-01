import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ProjectStatusCategory } from 'generated/prisma';
import { z } from 'zod';
import { boolish } from '@/shared/utils/pagination/pagination.utils';

export class CreateProjectTypeDto {
    @ApiProperty({ example: 'Website', description: 'Type name, 1 to 120 characters. A unique slug is generated from it.' })
    @IsString()
    @MinLength(1)
    @MaxLength(120)
    name: string;

    @ApiProperty({ required: false, description: 'Description, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, description: 'Template normally used for projects of this type (UUID).' })
    @IsOptional()
    @IsUUID()
    default_template_id?: string;

    @ApiProperty({ required: false, type: [String], description: 'Project workspace sections switched on by default for projects of this type.' })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    enabled_sections?: string[];

    @ApiProperty({ required: false, description: "Make this the organization's default type. Clears the flag on the previous default." })
    @IsOptional()
    @IsBoolean()
    is_default?: boolean;

    @ApiProperty({ required: false, description: 'Position in the type list.' })
    @IsOptional()
    @IsInt()
    sort_order?: number;
}
export class UpdateProjectTypeDto extends PartialType(CreateProjectTypeDto) { }

export class CreateProjectStatusDto {
    @ApiProperty({ example: 'In delivery', description: 'Status name, 1 to 80 characters. A unique slug is generated from it.' })
    @IsString()
    @MinLength(1)
    @MaxLength(80)
    name: string;

    @ApiProperty({ enum: ProjectStatusCategory, description: 'Fixed category that drives lifecycle behaviour: `DRAFT`, `PLANNED`, `NOT_STARTED`, `IN_PROGRESS`, `ON_HOLD`, `BLOCKED`, `READY_FOR_COMPLETION`, `COMPLETED`, `CANCELLED` or `ARCHIVED`.' })
    @IsEnum(ProjectStatusCategory)
    category: ProjectStatusCategory;

    @ApiProperty({ required: false, example: 'blue', description: 'Semantic color token name, such as `info`, `warning` or `success`, up to 20 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(20)
    color?: string;

    @ApiProperty({ required: false, description: 'Position in the status list.' })
    @IsOptional()
    @IsInt()
    sort_order?: number;

    @ApiProperty({ required: false, description: 'Make this the status new projects get. Clears the flag on the previous default.' })
    @IsOptional()
    @IsBoolean()
    is_default?: boolean;

    @ApiProperty({ required: false, type: [String], description: 'Slugs of the statuses a project may move to from this one. Empty means any status.' })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    allowed_transitions?: string[];
}
export class UpdateProjectStatusDto extends PartialType(CreateProjectStatusDto) { }

/**
 * Template structure (05 §37), validated by `TemplateStructureSchema` (utils/template-structure.ts). Offsets are days from
 * the project's planned start.
 * { milestones: [{ key, name, offset_days, customer_visible, is_billing_milestone }],
 *   workstreams: [{ name }], deliverables: [{ name, milestone_key, customer_visible }],
 *   tasks: [{ title, milestone_key, priority, estimate_points, offset_days }],
 *   checklists: [{ name, phase, items: [string | { title, is_required }] }] }
 */
export class CreateProjectTemplateDto {
    @ApiProperty({ example: 'Website build (6 weeks)', description: 'Template name, 1 to 160 characters.' })
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name: string;

    @ApiProperty({ required: false, description: 'Description, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, description: 'Project type the template is for (UUID).' })
    @IsOptional()
    @IsUUID()
    type_id?: string;

    @ApiProperty({ required: false, description: "Template structure for version 1: `milestones` (`key`, `name`, `offset_days`, `customer_visible`, `is_billing_milestone`), `workstreams`, `deliverables` (`milestone_key`), `tasks` (`title`, `milestone_key`, `priority`, `estimate_points`, `offset_days`) and `checklists` (`name`, `phase`, `items`). Offsets are whole days from the project's planned start. Defaults to an empty structure." })
    @IsOptional()
    @IsObject()
    structure?: Record<string, unknown>;
}

export class UpdateProjectTemplateDto {
    @ApiProperty({ required: false, description: 'Template name, 1 to 160 characters.' })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name?: string;

    @ApiProperty({ required: false, description: 'Description, up to 2000 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, description: 'Project type the template is for (UUID).' })
    @IsOptional()
    @IsUUID()
    type_id?: string;

    @ApiProperty({ required: false, description: '`false` deactivates the template so it can no longer be used for new projects; `true` reactivates it.' })
    @IsOptional()
    @IsBoolean()
    is_active?: boolean;
}

export class PublishTemplateVersionDto {
    @ApiProperty({ description: "Complete structure of the new version, in the same format as on create. Becomes the template's current version." })
    @IsObject()
    structure: Record<string, unknown>;

    @ApiProperty({ required: false, description: 'What changed in this version, up to 500 characters.' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    change_summary?: string;
}

/**
 * "Make this a template" (POST /projects/:id/save-as-template). Defaults: "<project name> template", the project's description and type.
 * The project's tasks are its own work, so they are copied only when `include_tasks` is true.
 */
export class SaveProjectAsTemplateDto {
    @ApiProperty({ required: false, example: 'Website build template', description: 'Template name, 1 to 160 characters. Defaults to "<project name> template".' })
    @IsOptional()
    @IsString()
    @MinLength(1)
    @MaxLength(160)
    name?: string;

    @ApiProperty({ required: false, description: "Template description. Defaults to the project's description." })
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    description?: string;

    @ApiProperty({ required: false, description: "Project type of the template (UUID). Defaults to the project's type." })
    @IsOptional()
    @IsUUID()
    type_id?: string;

    @ApiProperty({ required: false, default: false, description: "Also copy the project's open top-level tasks as template tasks. Default `false`." })
    @IsOptional()
    @IsBoolean()
    include_tasks?: boolean;
}

export const SaveProjectAsTemplateSchema = z.object({
    id: z.string().uuid().describe('Project id'),
    name: z.string().trim().min(1).max(160).optional(),
    description: z.string().max(2000).optional(),
    type_id: z.string().uuid().optional(),
    include_tasks: z.boolean().optional().describe("Also copy the project's open top-level tasks as template tasks (default false: tasks are the project's own work)"),
});

export const IncludeArchivedSchema = z.object({ include_archived: boolish.describe('Set to `true` to include archived types and statuses, or deactivated templates. Default `false`.') });

export type IncludeArchived = z.infer<typeof IncludeArchivedSchema>;
