import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { NotificationAdminService } from '../notification-admin.service';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { CreateTemplateInput, CreateTemplateSchema, PreviewTemplateInput, PreviewTemplateSchema, TemplateQuery, TemplateQuerySchema, UpdateTemplateInput, UpdateTemplateSchema } from '../../dto/notification-admin.dto';
import { ZodBodyPipe } from '@/shared/pipes/zod-body.pipe';

export const TEMPLATE_ID = { name: 'id', description: 'ID of the notification template (UUID).' };

/** 14 §10 — templates per event type, channel and locale (+ version history). */
@ApiTags('Notifications · Admin')
@ApiBearerAuth()
@Controller('notification-templates')
@UseGuards(JwtGuard, PermissionsGuard)
export class NotificationTemplatesController {
    constructor(private readonly admin: NotificationAdminService) { }

    @Get()
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'List notification templates',
        description: 'Returns a page of your organization\'s notification templates, most recently updated first (`order_by` accepts `updated_at` and `created_at`), each with its event type. Filter by `event_type_id` and `channel`; `search` matches the title and the event key.',
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TemplateQuerySchema)) q: TemplateQuery) {
        return this.admin.listTemplates(ctx, q);
    }

    @Post('preview')
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Preview a notification template',
        description: 'Renders template text with sample data without saving or sending anything. `{{variable}}` placeholders are filled from built-in sample values (`title`, `body`, `entity_label`, `url`, `actor.name`, `recipient.name`, `organization.name`) merged with your `sample`. Returns the rendered `subject`, `title`, `body`, the email `html` and `missing_variables`: placeholders with no value.',
    })
    preview(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(PreviewTemplateSchema)) dto: PreviewTemplateInput) {
        return this.admin.previewTemplate(ctx, dto);
    }

    @Get(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Get a notification template',
        description: 'Returns one template with its event type (including the event\'s payload schema, useful for variables) and up to 30 earlier versions, newest first. Answers `404` `template_not_found`.',
    })
    get(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.getTemplate(ctx, id);
    }

    @Post()
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Create a notification template',
        description: 'Creates the organization\'s template for one event type, channel and locale (`null` locale is the fallback for every language). Deliveries on that channel then use it instead of the event\'s own title and text. Answers `404` `event_type_not_found`, and `409` `template_exists` (with `template_id`) when that combination already has a template. Records an audit event and publishes `notification.template.created`.',
    })
    create(@CurrentOrg() ctx: OrgContext, @Body(new ZodBodyPipe(CreateTemplateSchema)) dto: CreateTemplateInput) {
        return this.admin.createTemplate(ctx, dto);
    }

    @Patch(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Update a notification template',
        description: 'Saves new content for a template: the previous content is kept as a version and `version` is incremented. Omitted fields keep their value. Records an audit event with the previous text and publishes `notification.template.updated`.',
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodBodyPipe(UpdateTemplateSchema)) dto: UpdateTemplateInput) {
        return this.admin.updateTemplate(ctx, id, dto);
    }

    @Post(':id/versions/:version/restore')
    @ApiParam(TEMPLATE_ID)
    @ApiParam({ name: 'version', description: 'Version number to restore (integer, from the template\'s version history).' })
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Restore a notification template version',
        description: 'Copies the content of an earlier version back into the template, saved as a new version, so history is never lost. Answers `404` `template_version_not_found`. Same side effects as updating the template.',
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Param('version', ParseIntPipe) version: number) {
        return this.admin.restoreTemplateVersion(ctx, id, version);
    }

    @Delete(':id')
    @ApiParam(TEMPLATE_ID)
    @RequirePermission('notifications.templates.manage')
    @ApiOperation({
        summary: 'Delete a notification template',
        description: 'Permanently deletes the template; deliveries for that event, channel and locale fall back to the event\'s own title and text. Records an audit event, publishes `notification.template.deleted` and returns `{ success: true }`.',
    })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.deleteTemplate(ctx, id);
    }
}
