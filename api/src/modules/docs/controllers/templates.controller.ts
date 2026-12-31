import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { DocsTemplatesService } from '../services/templates.service';
import { CreateTemplateDto, TemplateFromPageDto, TemplateFromPageSchema, TemplateQuery, TemplateQuerySchema, UpdateTemplateDto } from '../dto/template.dto';

const TEMPLATE_ID = { name: 'id', description: 'ID of the template (UUID).' };

@ApiTags('Docs · Templates')
@ApiBearerAuth()
@Controller('docs/templates')
@UseGuards(JwtGuard, PermissionsGuard)
export class DocsTemplatesController {
    constructor(private readonly templates: DocsTemplatesService) { }

    @Get()
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'List templates',
        description: [
            "Returns the template gallery: built-in system templates and your organization's own templates, paginated. Featured templates come first, then system templates, then by sort order and name. Each template includes its space and the number of pages created from it.",
            '',
            '- `source`: `system` for built-in templates only, `organization` for your own only. Both by default.',
            '- `space_id`: templates offered in that space plus those offered everywhere.',
            '- `category`, `page_type` and `featured` narrow the list; `search` matches name and description.',
            '- Archived templates are excluded unless `archived=true`.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TemplateQuerySchema)) query: TemplateQuery) {
        return this.templates.findAll(ctx, query);
    }

    @Get(':id')
    @RequirePermission('docs.pages.read')
    @ApiOperation({
        summary: 'Get a template',
        description: 'Returns one system or organization template, including its Markdown body, space and the number of pages created from it. Answers `404` `wiki_template_not_found` when it does not exist or belongs to another organization.',
    })
    @ApiParam(TEMPLATE_ID)
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.findOne(ctx, id);
    }

    @Post()
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Create a template',
        description: 'Creates an organization template that can be used with `template_id` when creating a page. A unique slug is generated from the name. Set `space_id` to offer the template only in one space. Answers `400` `wiki_space_not_found` for an unknown space. Records `wiki_template.created` and emits `docs.template.created`.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTemplateDto) {
        return this.templates.create(ctx, dto);
    }

    @Post('from-page')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Create a template from a page',
        description: [
            'Saves a page you can read as a new organization template, copying its icon, page type and Markdown body. The name defaults to the page title. This is also how an imported page becomes a reusable template.',
            '',
            'Answers `404` `wiki_page_not_found` when the page is not readable and `400` `wiki_space_not_found` for an unknown `space_id`. Records `wiki_template.created` and `wiki_template.saved_from_page`, and emits `docs.template.created`.',
        ].join('\n'),
    })
    createFromPage(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(TemplateFromPageSchema)) dto: TemplateFromPageDto) {
        return this.templates.createFromPage(ctx, dto);
    }

    @Patch(':id')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Update a template',
        description: 'Updates an organization template. Pages already created from it do not change. System templates are read-only: they answer `403` `wiki_template_system`; duplicate them first. Records `wiki_template.updated` and emits `docs.template.updated`.',
    })
    @ApiParam(TEMPLATE_ID)
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTemplateDto) {
        return this.templates.update(ctx, id, dto);
    }

    @Post(':id/duplicate')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Duplicate a template',
        description: 'Copies a system or organization template into a new organization template named "<name> (copy)", with the same description, icon, page type, category, body and review interval. The copy is not featured and not limited to a space. Use this to customise a built-in template. Returns the new template.',
    })
    @ApiParam(TEMPLATE_ID)
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.duplicate(ctx, id);
    }

    @Post(':id/archive')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Archive a template',
        description: 'Archives an organization template: it leaves the gallery and can no longer be used to create pages, but can be unarchived at any time. System templates answer `403` `wiki_template_system`. Records `wiki_template.archived`.',
    })
    @ApiParam(TEMPLATE_ID)
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.setArchived(ctx, id, true);
    }

    @Post(':id/unarchive')
    @RequirePermission('docs.spaces.manage')
    @ApiOperation({
        summary: 'Unarchive a template',
        description: 'Returns an archived organization template to the gallery. System templates answer `403` `wiki_template_system`. Records `wiki_template.unarchived`.',
    })
    @ApiParam(TEMPLATE_ID)
    unarchive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.setArchived(ctx, id, false);
    }
}
