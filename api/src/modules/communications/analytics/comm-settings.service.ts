import { Injectable } from '@nestjs/common';
import { ModuleKey, Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { UpdateCommSettingsDto } from './dto/analytics.dto';

/** Organization-wide communication policy (11 "Settings"): approvals, quiet hours, frequency cap, double opt-in. */
@Injectable()
export class CommSettingsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
    ) { }

    /** The saved settings, or the defaults when they were never saved. */
    async get(ctx: OrgContext) {
        return (await this.prisma.commSettings.findUnique({ where: { organization_id: ctx.organization_id } })) ?? {
            organization_id: ctx.organization_id, approval_required: false, approval_min_recipients: null, quiet_hours_start: null, quiet_hours_end: null,
            max_marketing_per_week: null, footer_address: null, double_opt_in_default: true, retention_days_bodies: null, retention_days_event_pii: null, default_language: null, default_timezone: null,
        };
    }

    async update(ctx: OrgContext, dto: UpdateCommSettingsDto) {
        const before = await this.prisma.commSettings.findUnique({ where: { organization_id: ctx.organization_id } });
        const data = { ...dto, updated_by_membership_id: ctx.membership_id } as Prisma.CommSettingsUncheckedUpdateInput;
        const row = await this.prisma.commSettings.upsert({
            where: { organization_id: ctx.organization_id },
            update: data,
            create: { ...(data as Prisma.CommSettingsUncheckedCreateInput), organization_id: ctx.organization_id },
        });
        await this.audit.record(ctx, 'communications.settings.updated', { resource_type: 'comm_settings', resource_id: ctx.organization_id, metadata: { before, after: dto, sensitive: true } });
        this.events.publish(ctx, { event_key: 'communications.settings.updated', module: ModuleKey.COMMUNICATION, entity_kind: 'comm_settings', entity_id: ctx.organization_id, payload: {}, changes: dto as Record<string, unknown> });
        return row;
    }
}
