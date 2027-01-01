import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { FileTemplatesService } from '../services/file-templates.service';
import {
    ApplyFolderTemplateInput, ApplyFolderTemplateSchema, CreateDocumentTemplateInput, CreateDocumentTemplateSchema, CreateFolderTemplateInput, CreateFolderTemplateSchema,
    GenerateDocumentInput, GenerateDocumentSchema, TemplateQuery, TemplateQuerySchema, UpdateDocumentTemplateInput, UpdateDocumentTemplateSchema, UpdateFolderTemplateInput,
    UpdateFolderTemplateSchema,
} from '../dto/templates.dto';

/** 17 §4, §7 — folder templates (documents.folders.manage) and document templates (documents.templates.*). */
@ApiTags('Files · Templates')
@ApiBearerAuth()
@Controller('files')
@UseGuards(JwtGuard, PermissionsGuard)
export class FileTemplatesController {
    constructor(private readonly templates: FileTemplatesService) { }

    @Get('folder-templates')
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'List folder templates',
        description: [
            'Returns a paginated list of folder templates: reusable folder trees you can create in one call for a project, a customer or the organization. Live templates are listed by default; pass `archived=true` for archived ones. `search` matches the template name.',
            '',
            'Default templates come first, then templates are sorted by name. Each template includes its `project_type` (`id`, `name`), `folder_count` (folders in the tree, nested ones included) and `applied_count` (folders created from it).',
        ].join('\n'),
    })
    listFolderTemplates(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TemplateQuerySchema)) query: TemplateQuery) {
        return this.templates.listFolderTemplates(ctx, query);
    }

    @ApiOperation({
        summary: 'Create a folder template',
        description: [
            'Creates a folder template from a nested `structure` of folder names. Each node can set `customer_visible` and hold up to 50 `children`.',
            '',
            '`target` says what the template is for (`ORGANIZATION` when omitted); use `project_type_id` to tie a `PROJECT_TYPE` template to a project type. Records an audit event and publishes the `documents.folder_template.created` event.',
            '',
            '`400` `project_type_not_found` when `project_type_id` does not belong to the organization.',
        ].join('\n'),
    })
    @Post('folder-templates')
    @RequirePermission('documents.folders.manage')
    createFolderTemplate(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(CreateFolderTemplateSchema)) dto: CreateFolderTemplateInput) {
        return this.templates.createFolderTemplate(ctx, dto);
    }

    @ApiParam({ name: 'id', description: 'ID of the folder template (UUID).' })
    @ApiOperation({
        summary: 'Get a folder template',
        description: [
            'Returns a folder template, archived or not, with its full `structure` tree. `404` `folder_template_not_found` when it does not exist.',
        ].join('\n'),
    })
    @Get('folder-templates/:id')
    @RequirePermission('documents.documents.read')
    getFolderTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.getFolderTemplate(ctx, id);
    }

    @ApiParam({ name: 'id', description: 'ID of the folder template (UUID).' })
    @ApiOperation({
        summary: 'Update a folder template',
        description: [
            'Changes a folder template. Sending `structure` replaces the whole tree. Folders already created from the template are not changed.',
            '',
            'Records an audit event. `404` `folder_template_not_found`; `400` `project_type_not_found` when `project_type_id` does not belong to the organization.',
        ].join('\n'),
    })
    @Patch('folder-templates/:id')
    @RequirePermission('documents.folders.manage')
    updateFolderTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(UpdateFolderTemplateSchema)) dto: UpdateFolderTemplateInput) {
        return this.templates.updateFolderTemplate(ctx, id, dto);
    }

    @ApiParam({ name: 'id', description: 'ID of the folder template (UUID).' })
    @ApiOperation({
        summary: 'Archive a folder template',
        description: [
            'Archives a folder template so it can no longer be applied. Folders created from it stay. Archived templates are never purged and can be restored.',
            '',
            'Records an audit event. `404` `folder_template_not_found` when it does not exist.',
        ].join('\n'),
    })
    @Post('folder-templates/:id/archive')
    @RequirePermission('documents.folders.manage')
    archiveFolderTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.setFolderTemplateArchived(ctx, id, true);
    }

    @ApiParam({ name: 'id', description: 'ID of the folder template (UUID).' })
    @ApiOperation({
        summary: 'Restore a folder template',
        description: [
            'Un-archives a folder template so it can be applied again. Records an audit event. `404` `folder_template_not_found` when it does not exist.',
        ].join('\n'),
    })
    @Post('folder-templates/:id/restore')
    @RequirePermission('documents.folders.manage')
    restoreFolderTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.setFolderTemplateArchived(ctx, id, false);
    }

    @Post('folder-templates/:id/apply')
    @RequirePermission('documents.folders.manage')
    @ApiParam({ name: 'id', description: 'ID of the folder template (UUID).' })
    @ApiOperation({
        summary: 'Apply a folder template',
        description: [
            "Creates the template's folder tree in one call, depth first, inside `parent_folder_id` (or at the top level when omitted). Pass `root_name` to wrap the tree in a new root folder; otherwise the template's top-level folders are created directly in the parent.",
            '',
            'Folders are created with the same checks as a normal folder create (access to the parent, maximum depth, name rules) and are linked to the template. `project_id` and `company_id` are set on folders created at the top level.',
            '',
            'The response lists every created folder (`id`, `name`, `parent_folder_id`) and the `root_folder_id`. Records an audit event and publishes the `documents.folder_template.applied` event.',
            '',
            '- `400` `folder_template_archived` when the template is archived.',
            '- `404` `folder_template_not_found` when it does not exist.',
        ].join('\n'),
    })
    applyFolderTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(ApplyFolderTemplateSchema)) dto: ApplyFolderTemplateInput) {
        return this.templates.applyFolderTemplate(ctx, id, dto);
    }

    @Get('document-templates')
    @RequirePermission('documents.templates.read')
    @ApiOperation({
        summary: 'List document templates',
        description: [
            'Returns a paginated list of document templates, sorted by name. A document template is a text document with `{{placeholders}}` that you fill in to generate new documents. Pass `archived=true` for archived templates; `search` matches the name.',
            '',
            'Each template includes its declared `variables`, `usage_count`, `last_used_at`, its `category` and default `folder` (`id`, `name`), and `source_version`: the document version that holds the body.',
        ].join('\n'),
    })
    listDocumentTemplates(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TemplateQuerySchema)) query: TemplateQuery) {
        return this.templates.listDocumentTemplates(ctx, query);
    }

    @Post('document-templates')
    @RequirePermission('documents.templates.manage')
    @ApiOperation({
        summary: 'Create a document template',
        description: [
            'Turns an existing text document (Markdown, plain text, HTML, CSV, JSON, XML or YAML, at most 2 MB) into a template. The current version of `document_id` becomes the template body.',
            '',
            'Placeholders are written `{{key}}` or `{{key | fallback}}`. When `variables` is omitted they are detected from the body: a placeholder with a fallback becomes optional with that default, one without becomes required. The response is the full template, as returned by the get endpoint.',
            '',
            'Records an audit event and publishes the `documents.template.created` event.',
            '',
            '- `400` `template_source_not_text` when the document is not a text file, `template_source_missing` when it has no file, `template_too_large` above 2 MB.',
            '- `400` `category_not_found` when `category_id` does not belong to the organization.',
        ].join('\n'),
    })
    createDocumentTemplate(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(CreateDocumentTemplateSchema)) dto: CreateDocumentTemplateInput) {
        return this.templates.createDocumentTemplate(ctx, dto);
    }

    @Get('document-templates/:id')
    @RequirePermission('documents.templates.read')
    @ApiParam({ name: 'id', description: 'ID of the document template (UUID).' })
    @ApiOperation({
        summary: 'Get a document template',
        description: [
            'Returns a document template, archived or not, with its declared `variables`, `body_preview` (the first 20,000 characters of the body) and `detected_variables` (the placeholders currently found in the body, useful to check the declared list is complete).',
            '',
            '`404` `document_template_not_found` when it does not exist.',
        ].join('\n'),
    })
    getDocumentTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.getDocumentTemplate(ctx, id);
    }

    @ApiParam({ name: 'id', description: 'ID of the document template (UUID).' })
    @ApiOperation({
        summary: 'Update a document template',
        description: [
            'Changes a document template; omitted fields keep their value. Send `document_id` to point the template at the current version of a document, for example after editing the body. Sending `variables` replaces the declared list; it is not re-detected automatically.',
            '',
            'Records an audit event and returns the full template. Errors are the same as when creating a template, plus `404` `document_template_not_found`.',
        ].join('\n'),
    })
    @Patch('document-templates/:id')
    @RequirePermission('documents.templates.manage')
    updateDocumentTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(UpdateDocumentTemplateSchema)) dto: UpdateDocumentTemplateInput) {
        return this.templates.updateDocumentTemplate(ctx, id, dto);
    }

    @ApiParam({ name: 'id', description: 'ID of the document template (UUID).' })
    @ApiOperation({
        summary: 'Archive a document template',
        description: [
            'Archives a document template so it can no longer generate documents. Documents generated earlier are not affected. Archived templates are never purged and can be restored.',
            '',
            'Records an audit event and returns the template. `404` `document_template_not_found` when it does not exist.',
        ].join('\n'),
    })
    @Post('document-templates/:id/archive')
    @RequirePermission('documents.templates.manage')
    archiveDocumentTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.setDocumentTemplateArchived(ctx, id, true);
    }

    @ApiParam({ name: 'id', description: 'ID of the document template (UUID).' })
    @ApiOperation({
        summary: 'Restore a document template',
        description: [
            'Un-archives a document template so it can generate documents again. Records an audit event and returns the template. `404` `document_template_not_found` when it does not exist.',
        ].join('\n'),
    })
    @Post('document-templates/:id/restore')
    @RequirePermission('documents.templates.manage')
    restoreDocumentTemplate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.setDocumentTemplateArchived(ctx, id, false);
    }

    @Post('document-templates/:id/generate')
    @RequirePermission('documents.templates.read', 'documents.documents.create')
    @ApiParam({ name: 'id', description: 'ID of the document template (UUID).' })
    @ApiOperation({
        summary: 'Generate a document from a template',
        description: [
            'Fills the template placeholders with `values` and stores the result as a new document with source `GENERATED`, in the same format as the template body.',
            '',
            "Empty or missing values fall back to the variable's `default`, then to the placeholder's inline fallback. The document goes through the normal upload path (file type policy, folder access, audit event, events) and is filed in `folder_id`, or the template's default folder, with the template's category. Without `title` it is named after the template and today's date.",
            '',
            "The template's `usage_count` and `last_used_at` are updated. Records an audit event and publishes the `documents.template.generated` event. The response holds the new `document_id`, `title` and `filename`.",
            '',
            '- `400` `template_values_missing` with the labels in `missing` when a required variable has no value.',
            '- `400` `document_template_archived` when the template is archived.',
            '- `404` `document_template_not_found` when it does not exist.',
        ].join('\n'),
    })
    generate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodValidationPipe(GenerateDocumentSchema)) dto: GenerateDocumentInput) {
        return this.templates.generate(ctx, id, dto);
    }
}
