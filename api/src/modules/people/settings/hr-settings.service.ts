import { DefaultScheduleDayDto, UpdateHrSettingsDto } from './dto/hr-settings.dto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { PeopleAccessService } from '../common/people-access.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { DIRECTORY_FIELDS, SELF_SERVICE_FIELDS } from '../common/people.utils';
import { ModuleKey, Prisma } from 'generated/prisma';
import { defined } from '@/shared/utils/objects/defined.utils';

/** Sorted, de-duplicated days with hours computed from start/end minus the break. */
export function normalizeSchedule(days: DefaultScheduleDayDto[]) {
    const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const byDay = new Map<number, { weekday: number; start: string | null; end: string | null; break_minutes: number; hours: number }>();
    for (const d of days) {
        const span = d.start && d.end ? Math.max(0, mins(d.end) - mins(d.start) - (d.break_minutes ?? 0)) / 60 : 0;
        byDay.set(d.weekday, { weekday: d.weekday, start: d.start ?? null, end: d.end ?? null, break_minutes: d.break_minutes ?? 0, hours: Math.round((d.hours ?? span) * 100) / 100 });
    }
    return [...byDay.values()].filter((d) => d.hours > 0).sort((a, b) => a.weekday - b.weekday);
}

@Injectable()
export class HrSettingsService {
    constructor(private readonly prisma: PrismaService, private readonly access: PeopleAccessService, private readonly audit: AuditService, private readonly events: EventsService) { }

    async get(ctx: OrgContext) {
        const [settings, branches] = await Promise.all([
            this.access.settings(ctx.organization_id),
            this.prisma.branch.findMany({ where: { organization_id: ctx.organization_id, archived_at: null }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
        ]);
        return { ...settings, options: { self_service_fields: SELF_SERVICE_FIELDS, directory_fields: DIRECTORY_FIELDS, branches } };
    }

    async update(ctx: OrgContext, dto: UpdateHrSettingsDto) {
        const before = await this.access.settings(ctx.organization_id);
        if (dto.self_service_editable_fields) dto.self_service_editable_fields = dto.self_service_editable_fields.filter((f) => (SELF_SERVICE_FIELDS as readonly string[]).includes(f));
        if (dto.directory_visible_fields) dto.directory_visible_fields = dto.directory_visible_fields.filter((f) => (DIRECTORY_FIELDS as readonly string[]).includes(f));
        const { default_schedule, ...rest } = dto;
        const data: Prisma.EmployeeHrSettingsUpdateInput = defined(rest);
        if (default_schedule) {
            const days = normalizeSchedule(default_schedule);
            data.default_schedule = days.length ? (days as unknown as Prisma.InputJsonValue) : Prisma.DbNull;
            // The weekly default follows the schedule so capacity and leave math stay consistent.
            if (days.length && dto.default_weekly_hours === undefined) data.default_weekly_hours = days.reduce((s, d) => s + d.hours, 0);
        }
        const row = await this.prisma.employeeHrSettings.update({ where: { organization_id: ctx.organization_id }, data });
        const changed = Object.keys(defined(dto));
        await this.audit.record(ctx, 'employee_settings.updated', { resource_type: 'employee_hr_settings', resource_id: ctx.organization_id, metadata: { before: Object.fromEntries(changed.map((k) => [k, (before as any)[k]])), after: dto } });
        this.events.publish(ctx, { event_key: 'employees.settings.updated', module: ModuleKey.EMPLOYEES, entity_kind: 'employee_hr_settings', entity_id: ctx.organization_id, payload: { fields: changed } });
        return row;
    }
}
