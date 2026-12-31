import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ModuleKey } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { TrashService } from '@/shared/trash/trash.service';
import { TRASH_ACCESS_PERMISSIONS, TRASH_MANAGE_PERMISSIONS } from '@/shared/trash/trash.constants';
import {
    EmptyTrashInput,
    EmptyTrashSchema,
    TrashItemParams,
    TrashItemParamsSchema,
    TrashListQuery,
    TrashListQuerySchema,
    TrashModuleSchema,
    UpdateAppTrashSettingsInput,
    UpdateAppTrashSettingsSchema,
    UpdateTrashDefaultInput,
    UpdateTrashDefaultSchema,
} from '@/shared/trash/dto/trash.dto';

/**
 * The trash of every app (shared/trash). The guard lets in anyone holding a trash-related key; the service narrows
 * per app and record type (`*.delete` = see and restore that type, `*.trash.manage` = the whole app's trash,
 * permanent delete, empty, the app's period; `organizations.retention.manage` = the organization default).
 */
@ApiTags('Platform · Trash')
@ApiBearerAuth()
@Controller('trash')
@UseGuards(JwtGuard, PermissionsGuard)
export class TrashController {
    constructor(private readonly trash: TrashService) { }

    @Get()
    @RequireAnyPermission(...TRASH_ACCESS_PERMISSIONS)
    @ApiOperation({
        summary: "List an app's trash",
        description: [
            'Lists the trashed records of one app (`module`), newest deletion first, across every record type you may see. Use `type` to show a single record type and `search` to match its title fields (case-insensitive).',
            '',
            "**Visibility.** Holding a record type's `*.delete` key (for example `crm.contacts.delete`) shows that type's trashed records within your normal scope. The app's `*.trash.manage` key (for example `crm.trash.manage`) shows every type in the app's trash, regardless of scope.",
            '',
            '**Response.** Each item carries `type`, `title`, `subtitle`, `deleted_at`, `deleted_by` and `purge_at`: the time the daily clean-up deletes it for good, or `null` when the trash period is unlimited. Alongside the page you get `types` (count per record type), `retention_days`, `can_manage` and `legal_hold`.',
            '',
            '**Errors.** `403` `permission_denied` when you cannot see this trash or the requested type; `403` `module_disabled` when the app is turned off; `400` `trash_module_invalid` for an app without a trash.',
        ].join('\n'),
    })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TrashListQuerySchema)) query: TrashListQuery) {
        return this.trash.list(ctx, query);
    }

    @Get('settings')
    @RequireAnyPermission('organizations.retention.manage', ...TRASH_ACCESS_PERMISSIONS)
    @ApiOperation({
        summary: 'Get trash periods',
        description: [
            'Returns how long trashed records stay restorable: the organization default (`default_days`) and, for every enabled app with a trash, whether it inherits the default (`inherit`), its own `retention_days` and the `effective_days` it actually uses. A `null` period means records are kept until someone empties the trash.',
            '',
            'Also includes `legal_hold` (when true, nothing is deleted permanently) and the `can_manage_default` / per-app `can_manage` flags telling you which periods you may change.',
        ].join('\n'),
    })
    settings(@CurrentOrg() ctx: OrgContext) {
        return this.trash.settings(ctx);
    }

    @Put('settings')
    @RequirePermission('organizations.retention.manage')
    @ApiOperation({
        summary: 'Set the default trash period',
        description: [
            'Sets the organization-wide trash period in days (1 to 3650), used by every app that inherits the default. Send `retention_days: null` to keep trashed records until someone empties the trash by hand.',
            '',
            'The new period applies to records already in the trash: the daily clean-up compares each deletion date against the current period. Records an audit event and the `organizations.trash.retention_changed` event, and returns the full settings, as in Get trash periods.',
        ].join('\n'),
    })
    updateDefault(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(UpdateTrashDefaultSchema)) dto: UpdateTrashDefaultInput) {
        return this.trash.updateDefault(ctx, dto);
    }

    @Put('settings/:module')
    @RequireAnyPermission(...TRASH_MANAGE_PERMISSIONS)
    @ApiParam({ name: 'module', description: 'Module key of the app whose trash period to set, for example `CRM`, `PROJECTS` or `DOCUMENTS`.' })
    @ApiOperation({
        summary: "Set an app's trash period",
        description: [
            "Sets one app's trash period. Send `inherit: true` to follow the organization default, or `inherit: false` with `retention_days` (1 to 3650, or `null` to keep records until the trash is emptied by hand). With `inherit: false` and no `retention_days`, the period becomes unlimited.",
            '',
            "Requires the app's own `*.trash.manage` key (for example `projects.trash.manage`); otherwise `403` `permission_denied`. Records an audit event and the `organizations.trash.retention_changed` event, and returns the app's updated entry.",
        ].join('\n'),
    })
    updateApp(@CurrentOrg() ctx: OrgContext, @Param('module', new ZodValidationPipe(TrashModuleSchema)) module: ModuleKey, @Body(new ZodValidationPipe(UpdateAppTrashSettingsSchema)) dto: UpdateAppTrashSettingsInput) {
        return this.trash.updateApp(ctx, module, dto);
    }

    @Post('empty')
    @HttpCode(200)
    @RequireAnyPermission(...TRASH_MANAGE_PERMISSIONS)
    @ApiOperation({
        summary: "Empty an app's trash",
        description: [
            "Permanently deletes every trashed record of one app (`module`), or only one record type when `type` is given. This cannot be undone. Requires that app's `*.trash.manage` key.",
            '',
            'Records are deleted one by one, oldest first, together with their tags, custom field values, notes and links. The response reports how many were `purged` and lists the ones that `failed` with a `reason` (for example, another record still points at it). Record types that can only be removed by the clean-up job are skipped.',
            '',
            '**Errors.** `409` `legal_hold` while a legal hold is active; `403` `permission_denied` without the manage key; `400` `trash_type_invalid` when `type` cannot be emptied here.',
        ].join('\n'),
    })
    empty(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(EmptyTrashSchema)) dto: EmptyTrashInput) {
        return this.trash.empty(ctx, dto.module, dto.type);
    }

    @Post(':type/:id/restore')
    @HttpCode(200)
    @RequireAnyPermission(...TRASH_ACCESS_PERMISSIONS)
    @ApiParam({ name: 'type', description: 'Record type of the trashed item, as returned in `type` by List an app\'s trash (for example `crm_contact`).' })
    @ApiParam({ name: 'id', description: 'ID of the trashed record (UUID).' })
    @ApiOperation({
        summary: 'Restore a record from the trash',
        description: [
            "Moves a trashed record back to where it was. You need the record type's `*.delete` key and the record must be within your scope, or the app's `*.trash.manage` key. Some record types run their own checks before restoring.",
            '',
            'Records an audit event and publishes a `*.restored_from_trash` event for the record type. Returns `{ id, restored: true }`.',
            '',
            '**Errors.** `404` `not_in_trash` when the record is not in the trash or out of your reach; `403` `permission_denied`; `400` `trash_type_invalid` for an unknown type.',
        ].join('\n'),
    })
    restore(@CurrentOrg() ctx: OrgContext, @Param(new ZodValidationPipe(TrashItemParamsSchema)) params: TrashItemParams) {
        return this.trash.restore(ctx, params.type, params.id);
    }

    @Delete(':type/:id')
    @RequireAnyPermission(...TRASH_MANAGE_PERMISSIONS)
    @ApiParam({ name: 'type', description: 'Record type of the trashed item, as returned in `type` by List an app\'s trash (for example `crm_contact`).' })
    @ApiParam({ name: 'id', description: 'ID of the trashed record (UUID).' })
    @ApiOperation({
        summary: 'Delete a trashed record permanently',
        description: [
            "Deletes one trashed record for good, together with its tags, custom field values, notes and links. This cannot be undone. Requires the app's `*.trash.manage` key. Returns `{ id, purged: true }`, records an audit event and publishes a `*.deleted` event for the record type.",
            '',
            '**Errors.** `409` `legal_hold` while a legal hold is active; `409` `manual_purge_blocked` for record types only the clean-up job may remove; `404` `not_in_trash`; `403` `permission_denied`.',
        ].join('\n'),
    })
    purge(@CurrentOrg() ctx: OrgContext, @Param(new ZodValidationPipe(TrashItemParamsSchema)) params: TrashItemParams) {
        return this.trash.purge(ctx, params.type, params.id);
    }
}
