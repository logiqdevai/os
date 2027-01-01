import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequireAnyPermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZBody } from '@/shared/pipes/zod-body.pipe';
import { CrmBulkService } from './bulk.service';
import { BulkActionInput, BulkActionSchema } from './dto/bulk.dto';

const ANY = ['companies', 'contacts', 'leads', 'deals'].flatMap((r) => [`crm.${r}.update`, `crm.${r}.assign`, `crm.${r}.archive`]).concat('crm.deals.change_stage');

/** 02 §20, §29 — bulk actions from list selections (assign, tag, status/stage, lifecycle, archive). */
@ApiTags('CRM · Bulk actions')
@ApiBearerAuth()
@Controller('crm/bulk')
@UseGuards(JwtGuard, PermissionsGuard)
export class CrmBulkController {
    constructor(private readonly bulk: CrmBulkService) { }

    @Post()
    @RequireAnyPermission(...ANY)
    @ApiOperation({
        summary: 'Run a bulk action',
        description: [
            'Applies one action to up to 200 companies, contacts, leads or deals at once, for example assigning an owner, tagging, changing a lead status or deal stage, or archiving.',
            '',
            'Each record goes through the same rules as a single edit: permission, scope, validation, audit events and webhooks apply per record, and records outside your scope fail as not found. Partial success is normal: the response is `{ requested, succeeded, failed }`, where `succeeded` lists IDs and `failed` lists `{ id, reason }`.',
            '',
            'Supported actions per type: companies `assign`, `add_tag`, `remove_tag`, `set_lifecycle`, `set_type`, `archive`, `restore`; contacts the same without `set_type`; leads `assign`, tags, `set_status`, `archive`, `restore`; deals `assign`, tags, `set_stage`, `archive`, `restore`.',
            '',
            'A summary audit event `crm.records.bulk_updated` is recorded, and the event of the same name is published when at least one record changed.',
            '',
            '**Errors.** `400` `bulk_action_unsupported` for an action the type does not support; `400` `bulk_param_required` (with `field`) when the action is missing its parameter; `403` `permission_denied` when you lack the permission the action needs (`crm.<resource>.assign`, `.update`, `.archive` or `crm.deals.change_stage`).',
        ].join('\n'),
    })
    run(@CurrentOrg() ctx: OrgContext, @Body(ZBody(BulkActionSchema)) dto: BulkActionInput) {
        return this.bulk.run(ctx, dto);
    }
}
