import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, PipeTransform, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { CrmSettingsService } from './settings.service';
import { CreateSettingItemDto, ReorderSettingDto, SETTING_KINDS, SettingKind, UpdateSettingItemDto } from './dto/setting.dto';

class SettingKindPipe implements PipeTransform<string, SettingKind> {
    transform(value: string): SettingKind {
        if (!(SETTING_KINDS as readonly string[]).includes(value)) throw new BadRequestException({ message: `Unknown settings list ${value}`, code: 'invalid_kind' });
        return value as SettingKind;
    }
}

const ANY_CRM_READ = ['crm.deals.read', 'crm.leads.read', 'crm.companies.read', 'crm.contacts.read', 'crm.activities.read', 'crm.settings.manage'];

@ApiTags('CRM · Settings')
@ApiBearerAuth()
@Controller('crm')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmSettingsController {
    constructor(private readonly settings: CrmSettingsService) { }

    @Get('settings')
    @RequireAnyPermission(...ANY_CRM_READ)
    @ApiOperation({
        summary: 'Get CRM settings',
        description: [
            "Returns the organization's configurable CRM lists in one call: `lead_sources`, `lead_statuses`, `lifecycle_stages` and `loss_reasons`, each sorted by position, then name. Use them to fill pickers and to resolve IDs on leads, contacts, companies and deals.",
            '',
            'The first call for an organization creates the default lists. Archived options are left out unless you pass `archived=true` and hold `crm.settings.manage`.',
        ].join('\n'),
    })
    @ApiQuery({ name: 'archived', required: false, description: 'Pass `true` to include archived options. Only honored with `crm.settings.manage`.', schema: { type: 'string', enum: ['true', 'false'] } })
    all(@CurrentOrg() ctx: OrgContext, @Query('archived') archived?: string) {
        return this.settings.all(ctx, archived === 'true' && ctx.can('crm.settings.manage'));
    }

    @Get('members')
    @RequireAnyPermission(...ANY_CRM_READ)
    @ApiOperation({
        summary: 'List assignable members',
        description: 'Returns up to 200 active internal members of the organization, sorted by first name, for choosing owners and assignees on CRM records. `search` matches display name, first name, last name or email.',
    })
    @ApiQuery({ name: 'search', required: false, description: 'Case-insensitive match on name or email.', schema: { type: 'string' } })
    members(@CurrentOrg() ctx: OrgContext, @Query('search') search?: string) {
        return this.settings.members(ctx, search);
    }

    @Post('settings/:kind')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Create a settings option',
        description: [
            'Adds an option to one CRM list, placed last. Flags only apply to their own list and are ignored elsewhere. With `is_default: true` the option replaces the current default.',
            '',
            'Records a `crm.settings.changed` audit event and publishes the event of the same name.',
            '',
            '**Errors.** `400` `invalid_kind` for an unknown list; `400` `invalid_flags` when a lead status is both converted and lost.',
        ].join('\n'),
    })
    @ApiParam({ name: 'kind', enum: SETTING_KINDS, description: 'Settings list: `lead-sources`, `lead-statuses`, `lifecycle-stages` or `loss-reasons`.' })
    create(@CurrentOrg() ctx: OrgContext, @Param('kind', SettingKindPipe) kind: SettingKind, @Body() dto: CreateSettingItemDto) {
        return this.settings.create(ctx, kind, dto);
    }

    @Put('settings/:kind/order')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Reorder settings options',
        description: 'Sets the position of the listed options in the order given and returns all CRM settings lists, archived options included. Records a `crm.settings.changed` audit event. Answers `404` `reference_not_found` when an ID does not belong to the list.',
    })
    @ApiParam({ name: 'kind', enum: SETTING_KINDS, description: 'Settings list: `lead-sources`, `lead-statuses`, `lifecycle-stages` or `loss-reasons`.' })
    reorder(@CurrentOrg() ctx: OrgContext, @Param('kind', SettingKindPipe) kind: SettingKind, @Body() dto: ReorderSettingDto) {
        return this.settings.reorder(ctx, kind, dto.ids);
    }

    @Patch('settings/:kind/:id')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Update a settings option',
        description: 'Renames an option or changes its flags. Records already using it keep it. Making it the default removes the flag from the others. Records a `crm.settings.changed` audit event and publishes the event of the same name. Answers `404` `setting_not_found` and `400` `invalid_flags`.',
    })
    @ApiParam({ name: 'kind', enum: SETTING_KINDS, description: 'Settings list: `lead-sources`, `lead-statuses`, `lifecycle-stages` or `loss-reasons`.' })
    @ApiParam({ name: 'id', description: 'ID of the option (UUID).' })
    update(@CurrentOrg() ctx: OrgContext, @Param('kind', SettingKindPipe) kind: SettingKind, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSettingItemDto) {
        return this.settings.update(ctx, kind, id, dto);
    }

    @Post('settings/:kind/:id/archive')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Archive a settings option',
        description: [
            'Hides an option from pickers. Records that already use it keep it, and it can be restored at any time.',
            '',
            '**Errors.** `409` `setting_is_default` when the option is the default (make another one the default first); `409` `setting_required` when it is the last active converted or lost lead status.',
        ].join('\n'),
    })
    @ApiParam({ name: 'kind', enum: SETTING_KINDS, description: 'Settings list: `lead-sources`, `lead-statuses`, `lifecycle-stages` or `loss-reasons`.' })
    @ApiParam({ name: 'id', description: 'ID of the option (UUID).' })
    archive(@CurrentOrg() ctx: OrgContext, @Param('kind', SettingKindPipe) kind: SettingKind, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.archive(ctx, kind, id, true);
    }

    @Post('settings/:kind/:id/restore')
    @RequirePermission('crm.settings.manage')
    @ApiOperation({
        summary: 'Restore a settings option',
        description: 'Brings an archived option back into pickers. Records a `crm.settings.changed` audit event and publishes the event of the same name.',
    })
    @ApiParam({ name: 'kind', enum: SETTING_KINDS, description: 'Settings list: `lead-sources`, `lead-statuses`, `lifecycle-stages` or `loss-reasons`.' })
    @ApiParam({ name: 'id', description: 'ID of the option (UUID).' })
    restore(@CurrentOrg() ctx: OrgContext, @Param('kind', SettingKindPipe) kind: SettingKind, @Param('id', ParseUUIDPipe) id: string) {
        return this.settings.archive(ctx, kind, id, false);
    }
}
