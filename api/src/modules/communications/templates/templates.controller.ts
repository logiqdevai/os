import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { TemplatesService } from './templates.service';
import { CreateTemplateDto, PreviewTemplateDto, TemplateContentDto, TemplateQuery, TemplateQuerySchema, UpdateTemplateDto } from './dto/template.dto';

const TEMPLATE_ID = { name: 'id', description: 'ID of the template (UUID).' };
const VERSION_ID = { name: 'versionId', description: 'ID of the template version (UUID).' };
const NOT_FOUND = 'Answers `404` `template_not_found` when the template does not exist or is outside your branch scope.';

@ApiTags('Communications · Templates')
@ApiBearerAuth()
@Controller('communications/templates')
@UseGuards(JwtGuard, PermissionsGuard)
export class TemplatesController {
    constructor(private readonly templates: TemplatesService) { }

    @Get()
    @RequirePermission('communications.templates.read')
    @ApiOperation({
        summary: 'List templates',
        description: [
            'Returns a page of email and SMS templates, most recently updated first, each with its current published version (number, subject, publish time), the number of versions and its creator.',
            '',
            'Filter by `channel`, `kind`, `category` or `status`; `search` matches the name or description. Archived templates are hidden unless you pass `archived=true`, which returns only archived ones. Sort with `order_by` set to `name`, `created_at`, `updated_at`, `usage_count` or `last_used_at`.',
            '',
            '**Visibility.** At organization scope of `communications.templates.read` you see every template; at branch scope, templates of your branches, templates without a branch and templates you created.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TemplateQuerySchema)) query: TemplateQuery) {
        return this.templates.findAll(ctx, query);
    }

    @Post('preview')
    @RequirePermission('communications.templates.read')
    @ApiOperation({
        summary: 'Preview template content',
        description: [
            'Renders template content with personalization values without saving anything. Send inline content (`subject`, `preheader`, `body_html`, `body_text`) or a `version_id` to render a saved version.',
            '',
            'Values come from the CRM contact in `contact_id`, or from sample data (for example `Maria Papadopoulou` at `Acme Corp`) when omitted. Missing values use the inline fallback (`{{first_name | there}}`) or render empty; values in HTML are escaped.',
            '',
            'The response has the rendered `subject`, `preheader`, `body_html` and `body_text`, the `variables` used, the `missing_variables` without a value, `sms_segments` (billing segments of the text) and `sample` (`true` when sample data was used). Answers `404` `template_version_not_found` or `contact_not_found` for unknown references.',
        ].join('\n'),
    })
    preview(@CurrentOrg() ctx: OrgContext, @Body() dto: PreviewTemplateDto) {
        return this.templates.preview(ctx, dto);
    }

    @Get(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('communications.templates.read')
    @ApiOperation({
        summary: 'Get a template',
        description: 'Returns one template with its settings, the full `current_version` (the published content used when sending), the open `draft_version` (or `null`), the default sender identity, the branch and a summary of every version, newest first (number, status, subject, change note, publish time, author). ' + NOT_FOUND,
    })
    findOne(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.findOne(ctx, id);
    }

    @Get(':id/versions/:versionId')
    @ApiParam(TEMPLATE_ID)
    @ApiParam(VERSION_ID)
    @RequirePermission('communications.templates.read')
    @ApiOperation({
        summary: 'Get a template version',
        description: 'Returns one version of a template with its full content (`subject`, `preheader`, `body_html`, `body_text`, `design`), the `variables` it uses, its `status` (`DRAFT`, `PUBLISHED` or `ARCHIVED`) and change note. Use it to compare or roll back to an older version. Answers `404` `template_version_not_found` when the version does not belong to the template.',
    })
    version(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
        return this.templates.getVersion(ctx, id, versionId);
    }

    @Post()
    @RequirePermission('communications.templates.create')
    @ApiOperation({
        summary: 'Create a template',
        description: [
            'Creates an email or SMS template with its content as version 1, in `DRAFT`. Publish the version before campaigns or messages can use the template.',
            '',
            'Use `{{variables}}` in the subject and body (for example `{{first_name}}`, `{{company_name}}`, `{{unsubscribe_url}}`); the variables used are detected and stored. SMS templates keep only `body_text` (`400` `sms_body_text_required` when you send only HTML); for email, `body_text` is generated from `body_html` when omitted. `language` defaults to `en` and `use_branded_layout` to `true`.',
            '',
            'Errors: `409` `template_conflict` for a duplicate name; `404` `reference_not_found` for an unknown branch or sender identity. Records an audit event and emits `communications.template.created`. Returns the template as the get endpoint does.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateTemplateDto) {
        return this.templates.create(ctx, dto);
    }

    @Patch(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('communications.templates.update')
    @ApiOperation({
        summary: 'Update a template',
        description: [
            'Changes template settings (name, description, kind, category, language, default sender, branch, branded layout). Send only the fields to change. Content fields (`subject`, `preheader`, `body_html`, `body_text`, `design`) are saved into the draft version, never into the published one, so campaigns and messages keep using the published content until you publish again.',
            '',
            'Errors: `409` `template_archived` for an archived template (restore it first); `400` `template_channel_locked` when `channel` changes (create a new template for the other channel); `404` `reference_not_found`. Records an audit event and emits `communications.template.updated`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTemplateDto) {
        return this.templates.update(ctx, id, dto);
    }

    @Post(':id/versions')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('communications.templates.update')
    @ApiOperation({
        summary: 'Save a template draft',
        description: 'Saves content into the open draft version of the template, or starts a new draft numbered after the latest version when there is none. Fields you leave out keep their value from the current draft, or from the published version for a new draft. Published versions never change. Records an audit event. Returns the draft version; publish it to make it current. Answers `409` `template_archived` for an archived template (restore it first).',
    })
    saveDraft(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TemplateContentDto) {
        return this.templates.saveDraft(ctx, id, dto);
    }

    @Post(':id/versions/:versionId/publish')
    @ApiParam(TEMPLATE_ID)
    @ApiParam(VERSION_ID)
    @RequirePermission('communications.templates.update')
    @ApiOperation({
        summary: 'Publish a template version',
        description: [
            'Makes a version the current version of the template: new campaigns and messages that use the template get its content. The previously published version becomes `ARCHIVED` and the template becomes `ACTIVE`. You can also publish an older archived version to roll back. Campaigns keep the content they copied earlier.',
            '',
            'Publishing a version that is already published returns it unchanged. Errors: `409` `template_archived` for an archived template (restore it first), `400` `template_subject_required` (email without subject), `400` `template_body_required`, `404` `template_version_not_found`. Records an audit event and emits `communications.template.published`.',
        ].join('\n'),
    })
    publish(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
        return this.templates.publish(ctx, id, versionId);
    }

    @Post(':id/duplicate')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('communications.templates.create')
    @ApiOperation({
        summary: 'Duplicate a template',
        description: 'Creates a new template named "<name> (copy)" with the same settings and the content of the open draft (or the published version when there is no draft) as its version 1 draft. Use it to start a variation of an existing template. Answers `409` `template_conflict` when the copy name is taken. Records an audit event and emits `communications.template.created`.',
    })
    duplicate(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.duplicate(ctx, id);
    }

    @Post(':id/archive')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('communications.templates.archive')
    @ApiOperation({
        summary: 'Archive a template',
        description: 'Archives the template: its status becomes `ARCHIVED`, it is hidden from the default list, can no longer be used for new campaigns or messages, and its settings cannot be updated. Campaigns that already copied its content are not affected. Restorable at any time. Records an audit event and emits `communications.template.archived`.',
    })
    archive(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.archive(ctx, id);
    }

    @Post(':id/restore')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('communications.templates.archive')
    @ApiOperation({
        summary: 'Restore an archived template',
        description: 'Brings an archived template back. Its status returns to `ACTIVE` when it has a published version, otherwise to `DRAFT`. Records an audit event.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.restore(ctx, id);
    }

    @Delete(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('communications.templates.delete')
    @ApiOperation({
        summary: 'Delete a template',
        description: 'Moves the template to the Campaigns trash, where it can be restored until the trash retention period ends. Answers `409` `template_in_use` when a scheduled, sending or paused campaign uses it.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.templates.remove(ctx, id);
    }
}
