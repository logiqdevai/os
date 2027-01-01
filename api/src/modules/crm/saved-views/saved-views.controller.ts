import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireOrgMember } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod-validation.pipe';
import { SavedViewsService } from './saved-views.service';
import { SavedViewQuery, SavedViewQuerySchema } from './dto/saved-views-query.schema';
import { CreateSavedViewDto, UpdateSavedViewDto } from './dto/saved-views.dto';

/**
 * Personal views are self-service (any member); shared views need platform.saved_views.manage_shared (checked
 * in the service). A view only stores filters: the list endpoints still apply the caller's permissions and scope.
 */
@ApiTags('Platform · Saved views')
@ApiBearerAuth()
@Controller('saved-views')
@UseGuards(JwtGuard, PermissionsGuard)
export class SavedViewsController {
    constructor(private readonly views: SavedViewsService) { }

    @Get()
    @RequireOrgMember()
    @ApiOperation({
        summary: 'List saved views',
        description: 'Returns the views you can use for one entity type: your personal views, views shared with teams you belong to, and organization-wide views, sorted by visibility and name. Each view carries `can_edit`: personal views are editable by their owner, shared views by holders of `platform.saved_views.manage_shared`.',
    })
    findAll(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(SavedViewQuerySchema)) query: SavedViewQuery) {
        return this.views.findAll(ctx, query);
    }

    @Post()
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Create a saved view',
        description: [
            'Saves a named set of filters, sorting, grouping, columns and layout for a list. You become the owner; visibility defaults to `PERSONAL`. A view only stores settings: list endpoints still apply your permissions and scope when it is used.',
            '',
            'With `is_default: true` the view becomes your default for that entity type. Records a `saved_view.created` audit event.',
            '',
            '**Errors.** `403` `permission_denied` for a `TEAM` or `ORGANIZATION` view without `platform.saved_views.manage_shared`; `404` `reference_not_found` for an unknown `team_id`.',
        ].join('\n'),
    })
    create(@CurrentOrg() ctx: OrgContext, @Body() dto: CreateSavedViewDto) {
        return this.views.create(ctx, dto);
    }

    @Patch(':id')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Update a saved view',
        description: 'Changes the fields you send. You can edit your own personal views; shared views need `platform.saved_views.manage_shared`. Records a `saved_view.updated` audit event. Answers `404` `saved_view_not_found` for another member\'s personal view and `403` `permission_denied` for a shared view you cannot manage.',
    })
    @ApiParam({ name: 'id', description: 'ID of the saved view (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSavedViewDto) {
        return this.views.update(ctx, id, dto);
    }

    @Delete(':id')
    @RequireOrgMember()
    @ApiOperation({
        summary: 'Delete a saved view',
        description: 'Permanently deletes the view and returns `{ success: true }`. Same edit rules as updating. Records a `saved_view.deleted` audit event.',
    })
    @ApiParam({ name: 'id', description: 'ID of the saved view (UUID).' })
    remove(@CurrentOrg() ctx: OrgContext, @Param('id', ParseUUIDPipe) id: string) {
        return this.views.remove(ctx, id);
    }
}
