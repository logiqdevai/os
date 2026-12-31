import { Body, Controller, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { OrganizationRetentionDataClass } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PermissionsGuard } from '@/shared/authorization/guards/permissions.guard';
import { CurrentOrg, RequirePermission } from '@/shared/authorization/decorators/require-permission.decorator';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { AdminBody } from '../shared/zod-body.pipe';
import { RetentionService } from './retention.service';
import { DataClassParamSchema, UpdateRetentionPolicyInput, UpdateRetentionPolicySchema } from './dto/retention.dto';

const KEY = 'organizations.retention.manage';
export const LegalHoldSchema = z.object({
    enabled: z.boolean().describe('`true` suspends every purge for all data classes; `false` lifts the legal hold everywhere.'),
    reason: z.string().trim().max(500).nullable().optional().describe('Why the legal hold is needed, up to 500 characters. Required when `enabled` is `true`; stored on every policy and in the audit log.'),
}).strict();

/** Platform data retention + legal hold (01 §134). */
@ApiTags('Admin · Data retention')
@ApiBearerAuth()
@Controller('retention-policies')
@UseGuards(JwtGuard, PermissionsGuard)
export class RetentionController {
    constructor(private readonly retention: RetentionService) { }

    @Get()
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'List retention policies',
        description: [
            'Returns one retention policy per platform data class: `AUDIT_EVENTS`, `SESSIONS`, `INVITATIONS` and `WEBHOOK_DELIVERIES`. A class that was never configured is returned with its defaults and `is_default: true` (keep forever, no legal hold). Documents and messages have their own retention settings in their modules.',
            '',
            'Each policy includes `retention_days` (`null` = keep indefinitely), `action`, `legal_hold` and `legal_hold_reason`, `last_run_at`, who last changed it, the `allowed_actions` and `min_days` for the class, and `eligible`: how many records the next run would affect.',
        ].join('\n'),
    })
    findAll(@CurrentOrg() ctx: OrgContext) {
        return this.retention.findAll(ctx);
    }

    @Put(':dataClass')
    @RequirePermission(KEY)
    @ApiParam({ name: 'dataClass', enum: ['AUDIT_EVENTS', 'SESSIONS', 'INVITATIONS', 'WEBHOOK_DELIVERIES'], description: 'Data class whose policy you are setting.' })
    @ApiOperation({
        summary: 'Update a retention policy',
        description: [
            'Sets how long one class of platform data is kept and what happens after that. Fields you omit keep their current value. Returns the updated policy in the same shape as the list.',
            '',
            '- `SESSIONS`, `INVITATIONS` and `WEBHOOK_DELIVERIES` support `DELETE` only. Only ended sessions, non-pending invitations and finished webhook deliveries are removed.',
            '- `AUDIT_EVENTS` are never deleted: `ANONYMIZE` clears the IP address and user agent of old events, `ARCHIVE` (default) keeps them as they are.',
            '- Minimum periods: 365 days for audit events, 30 for sessions and invitations, 7 for webhook deliveries. The maximum is 3650.',
            '- `legal_hold: true` suspends purging for this class and needs a `legal_hold_reason`.',
            '',
            'Records a `retention.policy_changed` or `retention.legal_hold_changed` audit event and emits the matching `organizations.retention.*` event.',
            '',
            '**Errors.** `400` `retention_action_invalid`, `retention_too_short`, `legal_hold_reason_required`.',
        ].join('\n'),
    })
    update(@CurrentOrg() ctx: OrgContext, @Param('dataClass', new ZodValidationPipe(DataClassParamSchema)) dataClass: OrganizationRetentionDataClass, @Body(AdminBody(UpdateRetentionPolicySchema)) dto: UpdateRetentionPolicyInput) {
        return this.retention.update(ctx, dataClass, dto);
    }

    @Post('legal-hold')
    @HttpCode(200)
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Set the organization-wide legal hold',
        description: [
            'Turns the legal hold on or off for every data class at once, for example while a dispute or audit is ongoing. While the hold is on, retention runs skip every class and nothing is deleted or anonymized.',
            '',
            'Turning it on requires a `reason` (`400` `legal_hold_reason_required`). Each changed policy records a `retention.legal_hold_changed` audit event. Returns all policies, as in the list.',
        ].join('\n'),
    })
    legalHold(@CurrentOrg() ctx: OrgContext, @Body(AdminBody(LegalHoldSchema)) dto: z.infer<typeof LegalHoldSchema>) {
        return this.retention.setLegalHold(ctx, dto.enabled, dto.reason);
    }

    @Post('run')
    @HttpCode(200)
    @RequirePermission(KEY)
    @ApiOperation({
        summary: 'Run retention now',
        description: [
            'Applies the saved retention policies immediately instead of waiting for the daily run at 03:00 (server time). Deleted records cannot be restored.',
            '',
            'Returns `results` with one entry per saved policy: `data_class`, `action`, `affected` (records deleted or anonymized) and, when nothing was done, `skipped` (`legal_hold`, `keep_forever` or `archive_not_available`). Records a `retention.purged` audit event with the results.',
        ].join('\n'),
    })
    run(@CurrentOrg() ctx: OrgContext) {
        return this.retention.runNow(ctx);
    }
}
