import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { boolish } from '@/shared/utils/pagination/pagination.utils';
import { ProjectSettingsService } from '../services/project-settings.service';
import {
    CreateProjectStatusDto,
    CreateProjectTemplateDto,
    CreateProjectTypeDto,
    PublishTemplateVersionDto,
    UpdateProjectStatusDto,
    UpdateProjectTemplateDto,
    UpdateProjectTypeDto,
} from '../dto/project-settings.dto';

const IncludeArchivedSchema = z.object({ include_archived: boolish.describe('Set to `true` to include archived types and statuses, or deactivated templates. Default `false`.') });
type IncludeArchived = z.infer<typeof IncludeArchivedSchema>;

/** 05 §2, §4, §36–37 — project types, statuses and templates. Reading is open to project readers (pickers); changes need projects.settings.manage. */
@ApiTags('Projects · Setup')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtGuard, PermissionsGuard)
export class ProjectSettingsController {
    constructor(private readonly settings: ProjectSettingsService) { }

    @Get('project-types')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List project types',
        description: [
            'Returns the project types of the organization (for example Website, Mobile app, Maintenance), ordered by sort order and name, each with the number of projects that use it. Archived types are left out unless `include_archived=true`.',
            '',
            'The first call for an organization creates the default types and statuses if none exist yet.',
        ].join('\n'),
    })
    listTypes(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(IncludeArchivedSchema)) q: IncludeArchived) {
        return this.settings.listTypes(ctx, !!q.include_archived);
    }

    @Post('project-types')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Create a project type',
        description: [
            'Creates a project type. A unique slug is generated from the name. `enabled_sections` lists the project workspace sections switched on for projects of this type, and `default_template_id` records the template normally used for this type (it is not applied automatically when a project is created).',
            '',
            'With `is_default: true` the new type becomes the organization default and the previous default is cleared. Records an audit event and emits `projects.type.created`.',
        ].join('\n'),
    })
    createType(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateProjectTypeDto) {
        return this.settings.createType(ctx, dto);
    }

    @Patch('project-types/:id')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Update a project type',
        description: 'Updates the fields you send. Setting `is_default: true` clears the default flag on every other type. Returns `404` `project_type_not_found` when the type does not exist. Records an audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the project type (UUID).' })
    updateType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProjectTypeDto) {
        return this.settings.updateType(ctx, id, dto);
    }

    @Post('project-types/:id/archive')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Archive or restore a project type',
        description: [
            'Toggles the type between archived and active: an active type is archived, an archived one is restored. Archived types are hidden from the type list by default but stay on the projects that use them. The type also loses its default flag either way.',
            '',
            'Returns the updated type. Records `project_type.archived` or `project_type.restored` in the audit log.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project type (UUID).' })
    archiveType(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.archiveType(ctx, id);
    }

    @Get('project-statuses')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List project statuses',
        description: [
            'Returns the project statuses of the organization in their sort order, each with its `category`, `color`, `allowed_transitions` and the number of projects in it. Archived statuses are left out unless `include_archived=true`.',
            '',
            'The `category` drives behaviour: moving a project into a completed, cancelled or in-progress category sets the matching lifecycle dates. If the organization has no statuses yet, the defaults are created: Planned (default), In progress, On hold, Blocked, Ready for completion, Completed and Cancelled.',
        ].join('\n'),
    })
    listStatuses(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(IncludeArchivedSchema)) q: IncludeArchived) {
        return this.settings.listStatuses(ctx, !!q.include_archived);
    }

    @Post('project-statuses')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Create a project status',
        description: [
            'Creates a project status in one of the fixed categories (`DRAFT`, `PLANNED`, `NOT_STARTED`, `IN_PROGRESS`, `ON_HOLD`, `BLOCKED`, `READY_FOR_COMPLETION`, `COMPLETED`, `CANCELLED`, `ARCHIVED`). A unique slug is generated from the name; other statuses refer to it by slug in their `allowed_transitions`.',
            '',
            'With `is_default: true` it becomes the status new projects get, and the previous default is cleared. Records an audit event.',
        ].join('\n'),
    })
    createStatus(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateProjectStatusDto) {
        return this.settings.createStatus(ctx, dto);
    }

    @Patch('project-statuses/:id')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Update a project status',
        description: [
            'Updates the fields you send. `allowed_transitions` is the list of status slugs a project in this status may move to; an empty list allows any status. Setting `is_default: true` clears the default flag on every other status.',
            '',
            'Returns `404` `project_status_not_found` when the status does not exist. Records an audit event with before and after values.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project status (UUID).' })
    updateStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProjectStatusDto) {
        return this.settings.updateStatus(ctx, id, dto);
    }

    @Post('project-statuses/:id/archive')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Archive or restore a project status',
        description: [
            'Toggles the status between archived and active. Archived statuses can no longer be chosen for projects, but projects already in that status keep it.',
            '',
            'The default status cannot be archived: choose another default first, otherwise `409` `project_status_is_default`. Returns the updated status and records `project_status.archived` or `project_status.restored`.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project status (UUID).' })
    archiveStatus(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.archiveStatus(ctx, id);
    }

    @Get('project-templates')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'List project templates',
        description: 'Returns the active project templates of the organization, ordered by name, each with its type, its current version (including the full `structure`) and counts of projects and versions. Pass `include_archived=true` to include deactivated templates.',
    })
    listTemplates(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(IncludeArchivedSchema)) q: IncludeArchived) {
        return this.settings.listTemplates(ctx, !!q.include_archived);
    }

    @Get('project-templates/:id')
    @RequirePermission('projects.projects.read')
    @ApiOperation({
        summary: 'Get a project template',
        description: "Returns one template with its type, the full current version (including `structure`) and the version history, newest first, with each version's number, change summary and date. Returns `404` `project_template_not_found` when it does not exist.",
    })
    @ApiParam({ name: 'id', description: 'ID of the project template (UUID).' })
    getTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.getTemplate(ctx, id);
    }

    @Post('project-templates')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Create a project template',
        description: [
            'Creates a reusable project template and its first version from `structure`. The structure can hold `milestones` (each with a unique `key`, a name and an `offset_days` from the project start), `workstreams`, `deliverables` and `tasks` (linked to milestones by `milestone_key`, tasks with `offset_days` for the due date) and `checklists` with items. Unknown milestone keys are dropped.',
            '',
            'An invalid structure returns `400` `invalid_template_structure` with the `issues` found; an unknown `type_id` returns `400` `project_type_not_found`. Records an audit event and emits `projects.template.created`.',
        ].join('\n'),
    })
    createTemplate(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateProjectTemplateDto) {
        return this.settings.createTemplate(ctx, dto);
    }

    @Patch('project-templates/:id')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Update a project template',
        description: [
            'Changes the template name, description or type, or deactivates it with `is_active: false` (which sets `deprecated_at`; `true` reactivates it). Deactivated templates are hidden from the template list and cannot be used to create projects. The structure is changed by publishing a new version.',
            '',
            'Errors: `404` `project_template_not_found`, `400` `project_type_not_found`. Records an audit event.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project template (UUID).' })
    updateTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProjectTemplateDto) {
        return this.settings.updateTemplate(ctx, id, dto);
    }

    @Post('project-templates/:id/versions')
    @RequirePermission('projects.settings.manage')
    @ApiOperation({
        summary: 'Publish a template version',
        description: [
            'Publishes a new version of the template from `structure` and makes it the current version. Versions are immutable and numbered in sequence; projects created earlier keep the version they were created from, and new projects use the new one.',
            '',
            'The structure follows the same format and validation as on create (`400` `invalid_template_structure`). Records an audit event and emits `projects.template.version_published`. Returns the new version.',
        ].join('\n'),
    })
    @ApiParam({ name: 'id', description: 'ID of the project template (UUID).' })
    publishVersion(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PublishTemplateVersionDto) {
        return this.settings.publishVersion(ctx, id, dto);
    }
}
