import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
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
@ApiTags('Trash')
@ApiBearerAuth()
@Controller('trash')
@UseGuards(JwtGuard, PermissionsGuard)
export class TrashController {
    constructor(private readonly trash: TrashService) { }

    @Get()
    @RequireAnyPermission(...TRASH_ACCESS_PERMISSIONS)
    @ApiOperation({ summary: "One app's trash: trashed records the caller may see, per-type counts, the trash period and the legal hold" })
    list(@CurrentOrg() ctx: OrgContext, @Query(new ZodValidationPipe(TrashListQuerySchema)) query: TrashListQuery) {
        return this.trash.list(ctx, query);
    }

    @Get('settings')
    @RequireAnyPermission('organizations.retention.manage', ...TRASH_ACCESS_PERMISSIONS)
    @ApiOperation({ summary: 'Trash periods: the organization default and every app (inherited or its own)' })
    settings(@CurrentOrg() ctx: OrgContext) {
        return this.trash.settings(ctx);
    }

    @Put('settings')
    @RequirePermission('organizations.retention.manage')
    @ApiOperation({ summary: 'Set the organization default trash period (days; null = keep until emptied by hand)' })
    updateDefault(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(UpdateTrashDefaultSchema)) dto: UpdateTrashDefaultInput) {
        return this.trash.updateDefault(ctx, dto);
    }

    @Put('settings/:module')
    @RequireAnyPermission(...TRASH_MANAGE_PERMISSIONS)
    @ApiOperation({ summary: "Set one app's trash period: inherit the organization default or its own number of days" })
    updateApp(@CurrentOrg() ctx: OrgContext, @Param('module', new ZodValidationPipe(TrashModuleSchema)) module: ModuleKey, @Body(new ZodValidationPipe(UpdateAppTrashSettingsSchema)) dto: UpdateAppTrashSettingsInput) {
        return this.trash.updateApp(ctx, module, dto);
    }

    @Post('empty')
    @HttpCode(200)
    @RequireAnyPermission(...TRASH_MANAGE_PERMISSIONS)
    @ApiOperation({ summary: "Delete everything in one app's trash permanently (optionally one record type). Cannot be undone" })
    empty(@CurrentOrg() ctx: OrgContext, @Body(new ZodValidationPipe(EmptyTrashSchema)) dto: EmptyTrashInput) {
        return this.trash.empty(ctx, dto.module, dto.type);
    }

    @Post(':type/:id/restore')
    @HttpCode(200)
    @RequireAnyPermission(...TRASH_ACCESS_PERMISSIONS)
    @ApiOperation({ summary: 'Restore a record from the trash' })
    restore(@CurrentOrg() ctx: OrgContext, @Param(new ZodValidationPipe(TrashItemParamsSchema)) params: TrashItemParams) {
        return this.trash.restore(ctx, params.type, params.id);
    }

    @Delete(':type/:id')
    @RequireAnyPermission(...TRASH_MANAGE_PERMISSIONS)
    @ApiOperation({ summary: 'Delete a trashed record permanently. Cannot be undone' })
    purge(@CurrentOrg() ctx: OrgContext, @Param(new ZodValidationPipe(TrashItemParamsSchema)) params: TrashItemParams) {
        return this.trash.purge(ctx, params.type, params.id);
    }
}
