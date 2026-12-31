import { Body, Controller, Get, Param, ParseBoolPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { FileSettingsService } from '../services/file-settings.service';
import { CreateCategoryDto, UpdateCategoryDto, UpdateDocumentSettingsDto } from '../dto/settings.dto';
import { BigIntInterceptor } from '../utils/serialize.utils';

/** Document settings and categories (17 §4, §5, §8, §9). */
@ApiTags('Files · Settings')
@ApiBearerAuth()
@Controller('files')
@UseGuards(JwtGuard, PermissionsGuard)
@UseInterceptors(BigIntInterceptor)
export class FileSettingsController {
    constructor(private readonly settings: FileSettingsService) { }

    @Get('settings')
    @RequirePermission('documents.documents.read')
    @ApiOperation({
        summary: 'Get document settings',
        description: [
            "Returns the organization's file settings: upload limits (`max_file_size_bytes`, `allowed_mime_types`, `blocked_extensions`), virus scanning, folder depth, sharing policy (`public_links_enabled`, `public_link_max_days`, `default_share_expiry_days`), signed URL lifetime, watermarking, portal uploads and vault options.",
            '',
            'The settings are created with defaults on first read, so this always returns an object. `max_file_size_bytes` is returned as a string (it is a 64-bit integer).',
        ].join('\n'),
    })
    get(@CurrentOrg() ctx: OrgContext) {
        return this.settings.get(ctx.organization_id);
    }

    @Patch('settings')
    @RequirePermission('documents.storage.manage')
    @ApiOperation({
        summary: 'Update document settings',
        description: [
            "Changes the organization's file settings; omitted fields keep their value. New limits apply to uploads, folders and shares created from now on.",
            '',
            '`blocked_extensions` are stored lower-case without a leading dot (`.EXE` becomes `exe`). Records an audit event with the previous and new values and publishes the `documents.settings.updated` event.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Body() dto: UpdateDocumentSettingsDto) {
        return this.settings.update(ctx, dto);
    }

    @Get('categories')
    @RequirePermission('documents.documents.read')
    @ApiQuery({ name: 'include_archived', required: false, type: Boolean, description: '`true` also returns archived categories. Defaults to `false`.' })
    @ApiOperation({
        summary: 'List document categories',
        description: [
            "Returns the organization's document categories, sorted by their display order and then by name. Each category includes `_count.documents` (documents not in the trash).",
            '',
            'When the organization has no categories yet, the system categories (Contract, Proposal, Deliverable, Design, Specification, Invoice, Receipt, HR document, Policy, Other) are created first. Contract, Invoice and HR document are marked sensitive.',
        ].join('\n'),
    })
    categories(@CurrentOrg() ctx: OrgContext, @Query('include_archived', new ParseBoolPipe({ optional: true })) includeArchived?: boolean) {
        return this.settings.listCategories(ctx, !!includeArchived);
    }

    @Post('categories')
    @RequirePermission('documents.categories.manage')
    @ApiOperation({
        summary: 'Create a category',
        description: [
            'Creates a document category, added at the end of the display order. The slug is derived from the name.',
            '',
            'Records an audit event. `409` `category_conflict` when a category with the same name already exists.',
        ].join('\n'),
    })
    createCategory(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateCategoryDto) {
        return this.settings.createCategory(ctx, dto);
    }

    @Patch('categories/:id')
    @RequirePermission('documents.categories.manage')
    @ApiParam({ name: 'id', description: 'ID of the document category (UUID).' })
    @ApiOperation({
        summary: 'Update a category',
        description: [
            'Changes the name, description, color or defaults of a category, including system and archived categories; omitted fields keep their value. Existing documents keep their own `is_sensitive` and visibility settings.',
            '',
            'Records an audit event. `404` `category_not_found` when the category does not exist.',
        ].join('\n'),
    })
    updateCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto) {
        return this.settings.updateCategory(ctx, id, dto);
    }

    @Post('categories/:id/archive')
    @RequirePermission('documents.categories.manage')
    @ApiParam({ name: 'id', description: 'ID of the document category (UUID).' })
    @ApiOperation({
        summary: 'Archive a category',
        description: [
            'Archives a category so it is no longer offered when filing documents. Documents already in the category keep it. Archived categories are never purged and can be restored.',
            '',
            'Records an audit event. `409` `category_system` for system categories, which cannot be archived; `404` `category_not_found` when the category does not exist.',
        ].join('\n'),
    })
    archiveCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.archiveCategory(ctx, id);
    }

    @Post('categories/:id/restore')
    @RequirePermission('documents.categories.manage')
    @ApiParam({ name: 'id', description: 'ID of the document category (UUID).' })
    @ApiOperation({
        summary: 'Restore a category',
        description: [
            'Un-archives a category so it is offered again when filing documents. Idempotent: restoring a category that is not archived returns it unchanged.',
            '',
            'Records an audit event when something changed. `404` `category_not_found` when the category does not exist.',
        ].join('\n'),
    })
    restoreCategory(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.restoreCategory(ctx, id);
    }
}
