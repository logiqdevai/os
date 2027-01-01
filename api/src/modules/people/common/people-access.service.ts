import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { P, PERSONAL_FIELDS, eachDay, num, toDay } from './people.utils';
import { DayInfo } from './interfaces/people-access.interface';
import { addDays, isoDate, DAY_MS } from '@/shared/utils/dates/date.utils';
import { roundTo2 } from '@/shared/utils/numbers/round.utils';

/**
 * Shared rules of module 10: who the caller is as an employee, which employees a permission reaches (scope),
 * field-level stripping (01 §60), HR settings (lazy) and the working-day calendar (schedule minus holidays).
 * Every People service goes through here so the rules are written once.
 */
@Injectable()
export class PeopleAccessService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly authorization: AuthorizationService,
    ) { }

    /**
     * Active members holding every key in `keys` with a scope that reaches the employee (primary branch, department or
     * the record itself; organization-wide always). Never the employee themselves nor the caller. Used to ask HR.
     */
    async holdersFor(ctx: OrgContext, employee: { id: string; membership_id: string; primary_branch_id: string | null; department_team_id: string | null }, keys: string[]): Promise<string[]> {
        const record = { branch_id: employee.primary_branch_id, team_id: employee.department_team_id, resource_id: employee.id };
        const exclude = [employee.membership_id, ctx.membership_id];
        const sets = await Promise.all(keys.map((key) => this.authorization.membersWithPermission(ctx.organization_id, key, { record, exclude, limit: 500 })));
        return sets.reduce((acc, ids) => acc.filter((id) => ids.includes(id))).slice(0, 50);
    }

    /** The caller's own Employee record (null for service accounts or members without an HR record). */
    async me(ctx: OrgContext) {
        if (!ctx.membership_id) return null;
        return this.prisma.employee.findFirst({ where: { organization_id: ctx.organization_id, membership_id: ctx.membership_id } });
    }

    async meOrThrow(ctx: OrgContext) {
        const me = await this.me(ctx);
        if (!me) throw new NotFoundException({ message: 'You do not have an employee record in this organization yet', code: 'employee_record_missing' });
        return me;
    }

    /**
     * Employees reachable through a permission. Organization scope = all; branch/team scope = employees whose primary
     * branch / department / team membership is inside it. Without the key → nothing (callers add the "own" branch).
     * Organization scope returns a real condition, never `{}`: Prisma treats an empty filter inside `OR` as "no match".
     *
     * Always excludes employees in the trash: the filter is also used on child records (`leaveRequest.employee`,
     * `attendanceRecord.employee` …), where the automatic trash filter does not reach, so a trashed employee's leave,
     * attendance and reviews disappear with them. The People trash uses `scopeWhereIncludingTrash`.
     */
    scopeWhere(ctx: OrgContext, key: string): Prisma.EmployeeWhereInput | null {
        const where = this.scopeWhereIncludingTrash(ctx, key);
        return where && { ...where, deleted_at: null };
    }

    /** `scopeWhere` without the trash condition (the People trash reads trashed employees through it). */
    scopeWhereIncludingTrash(ctx: OrgContext, key: string): Prisma.EmployeeWhereInput | null {
        const scope = ctx.scopeOf(key);
        if (!scope) return null;
        if (scope.organization) return { organization_id: ctx.organization_id };
        const or: Prisma.EmployeeWhereInput[] = [];
        if (scope.branch_ids.length) {
            or.push({ primary_branch_id: { in: scope.branch_ids } });
            or.push({ membership: { branches: { some: { branch_id: { in: scope.branch_ids }, ended_at: null } } } });
        }
        if (scope.team_ids.length) {
            or.push({ department_team_id: { in: scope.team_ids } });
            or.push({ membership: { teams: { some: { team_id: { in: scope.team_ids }, ended_at: null } } } });
        }
        if (scope.resource_ids.length) or.push({ id: { in: scope.resource_ids } });
        return or.length ? { OR: or } : { id: '__none__' };
    }

    /** Scope for an "all" key, OR the caller's own record when they hold the "own" key. */
    readWhere(ctx: OrgContext, allKey: string, ownKey?: string): Prisma.EmployeeWhereInput {
        const all = this.scopeWhere(ctx, allKey);
        const own = ownKey && ctx.can(ownKey) && ctx.membership_id ? { membership_id: ctx.membership_id, deleted_at: null } : null;
        if (all && own) return ctx.scopeOf(allKey)?.organization ? all : { OR: [all, own] };
        if (all) return all;
        if (own) return own;
        return { id: '__none__' };
    }

    /** Load one employee the caller may reach through `allKey` (or as themselves with `ownKey`). 404 otherwise. */
    async employeeOrThrow(ctx: OrgContext, id: string, allKey: string, ownKey?: string) {
        const employee = await this.prisma.employee.findFirst({
            where: { id, organization_id: ctx.organization_id, ...this.readWhere(ctx, allKey, ownKey) },
        });
        if (!employee) throw new NotFoundException({ message: 'Employee not found', code: 'employee_not_found' });
        return employee;
    }

    isOwn(ctx: OrgContext, employee: { membership_id: string }) {
        return !!ctx.membership_id && employee.membership_id === ctx.membership_id;
    }

    /** True when the caller's employee is a (direct or indirect) manager of the employee. */
    async isManagerOf(ctx: OrgContext, employeeId: string) {
        const me = await this.me(ctx);
        if (!me) return false;
        let current = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { manager_employee_id: true } });
        for (let depth = 0; current?.manager_employee_id && depth < 12; depth++) {
            if (current.manager_employee_id === me.id) return true;
            current = await this.prisma.employee.findUnique({ where: { id: current.manager_employee_id }, select: { manager_employee_id: true } });
        }
        return false;
    }

    /** One EmployeeHrSettings row per organization, created with defaults on first use. */
    settings(orgId: string) {
        return this.prisma.employeeHrSettings.upsert({ where: { organization_id: orgId }, update: {}, create: { organization_id: orgId } });
    }

    /**
     * Field-level stripping (01 §60): personal data, compensation, HR notes and documents are removed when the caller
     * lacks the key; the removed property names are listed in `restricted_fields`. Own record: personal data is visible.
     */
    present<T extends Record<string, any>>(ctx: OrgContext, employee: T): T & { restricted_fields: string[]; is_me: boolean } {
        const out: Record<string, any> = { ...employee };
        const own = this.isOwn(ctx, employee as any);
        const restricted: string[] = [];
        if (!ctx.can(P.personalRead) && !own) {
            for (const f of PERSONAL_FIELDS) if (f in out) { delete out[f]; restricted.push(f); }
            if ('emergency_contacts' in out) { delete out.emergency_contacts; restricted.push('emergency_contacts'); }
        }
        const strip = (key: string, permission: string) => {
            if (key in out && !ctx.can(permission)) { delete out[key]; restricted.push(key); }
        };
        strip('compensations', P.compRead);
        strip('hr_notes', P.notesRead);
        if ('documents' in out && !ctx.can(P.docsRead)) {
            if (own) out.documents = (out.documents as any[]).filter((d) => d.employee_visible && !d.is_confidential);
            else { delete out.documents; restricted.push('documents'); }
        }
        strip('equipment', P.equipmentRead);
        return { ...(out as T), restricted_fields: restricted, is_me: own };
    }

    // ---------------------------------------------------------------- working days & holidays

    /** Expected hours per weekday (0 = Monday … 6 = Sunday) from the schedule effective on `on`, else 5 × (weekly/5). */
    async weekdayHours(employeeId: string, on: Date, fallbackWeekly?: number): Promise<number[]> {
        const schedule = await this.prisma.employeeWorkSchedule.findFirst({
            where: { employee_id: employeeId, effective_from: { lte: on }, OR: [{ effective_to: null }, { effective_to: { gte: on } }] },
            orderBy: { effective_from: 'desc' },
            include: { days: true },
        });
        const hours = [0, 0, 0, 0, 0, 0, 0];
        if (schedule?.days.length) {
            for (const d of schedule.days) hours[((d.weekday % 7) + 6) % 7] = num(d.hours); // weekday stored 0=Sun..6=Sat or 1..7
            return hours;
        }
        if (!schedule) {
            // No personal schedule: the organization's default schedule (EmployeeHrSettings.default_schedule) when set.
            const org = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { organization_id: true } });
            const settings = org ? await this.settings(org.organization_id) : null;
            const days = Array.isArray(settings?.default_schedule) ? (settings!.default_schedule as { weekday: number; hours: number }[]) : [];
            if (days.length && fallbackWeekly === undefined) {
                for (const d of days) hours[((d.weekday % 7) + 6) % 7] = num(d.hours);
                return hours;
            }
        }
        const weekly = schedule ? num(schedule.weekly_hours) : fallbackWeekly ?? 40;
        for (let i = 0; i < 5; i++) hours[i] = roundTo2(weekly / 5);
        return hours;
    }

    /** Company holidays (org-wide or for the branch) plus BranchHoliday rows, keyed by YYYY-MM-DD. Recurring rows repeat yearly. */
    async holidays(orgId: string, branchId: string | null, from: Date, to: Date) {
        const [company, branch] = await Promise.all([
            this.prisma.companyHoliday.findMany({ where: { organization_id: orgId, OR: [{ date: { gte: from, lte: to } }, { recurring: true }] } }),
            branchId ? this.prisma.branchHoliday.findMany({ where: { branch_id: branchId, OR: [{ date: { gte: from, lte: to } }, { recurring: true }] } }) : Promise.resolve([]),
        ]);
        const map = new Map<string, { name: string; half: boolean }>();
        const years = new Set<number>();
        for (let y = from.getUTCFullYear(); y <= to.getUTCFullYear(); y++) years.add(y);
        const put = (date: Date, recurring: boolean, value: { name: string; half: boolean }) => {
            const dates = recurring ? [...years].map((y) => new Date(Date.UTC(y, date.getUTCMonth(), date.getUTCDate()))) : [date];
            for (const d of dates) if (d >= from && d <= to) map.set(isoDate(d), value);
        };
        for (const h of company) {
            if (h.applies_to_branch_ids.length && (!branchId || !h.applies_to_branch_ids.includes(branchId))) continue;
            put(h.date, h.recurring, { name: h.name, half: h.is_half_day });
        }
        for (const h of branch) put(h.date, h.recurring, { name: h.name, half: false });
        return map;
    }

    /**
     * Days off per member for scheduling (19 Calendar availability `honor_holidays` / `honor_leave`): company and branch
     * holidays and APPROVED leave, keyed YYYY-MM-DD with the part of the day that is off. Members without an employee
     * record get the organization-wide holidays and no leave. No caller scope: the calendar only removes this time from
     * availability and never shows what it is.
     */
    async daysOffForMembers(orgId: string, membershipIds: string[], from: Date, to: Date) {
        type Part = 'FULL_DAY' | 'FIRST_HALF' | 'SECOND_HALF';
        const out = new Map<string, { holidays: Map<string, Part>; leave: Map<string, Part> }>();
        if (!membershipIds.length) return out;
        const fromDay = toDay(from);
        const toDayInclusive = toDay(to);
        const employees = await this.prisma.employee.findMany({ where: { organization_id: orgId, membership_id: { in: membershipIds } }, select: { id: true, membership_id: true, primary_branch_id: true } });
        const byBranch = new Map<string, Map<string, Part>>();
        const holidaysFor = async (branchId: string | null) => {
            const key = branchId ?? '';
            if (!byBranch.has(key)) {
                const map = await this.holidays(orgId, branchId, fromDay, toDayInclusive);
                // A half-day holiday frees the second half of the day.
                byBranch.set(key, new Map([...map].map(([d, h]) => [d, h.half ? 'SECOND_HALF' : 'FULL_DAY'] as [string, Part])));
            }
            return byBranch.get(key)!;
        };
        const leave = employees.length
            ? await this.prisma.leaveRequest.findMany({
                where: { employee_id: { in: employees.map((e) => e.id) }, status: 'APPROVED', start_date: { lte: toDayInclusive }, end_date: { gte: fromDay } },
                select: { employee_id: true, start_date: true, end_date: true, start_day_part: true, end_day_part: true },
            })
            : [];
        for (const m of membershipIds) {
            const employee = employees.find((e) => e.membership_id === m);
            const days = new Map<string, Part>();
            for (const r of leave.filter((x) => employee && x.employee_id === employee.id)) {
                for (const d of eachDay(r.start_date, r.end_date)) {
                    if (d < fromDay || d > toDayInclusive) continue;
                    const first = d.getTime() === r.start_date.getTime();
                    const last = d.getTime() === r.end_date.getTime();
                    const part: Part = first && r.start_day_part !== 'FULL_DAY' ? r.start_day_part : last && r.end_day_part !== 'FULL_DAY' ? r.end_day_part : 'FULL_DAY';
                    const prev = days.get(isoDate(d));
                    days.set(isoDate(d), prev && prev !== part ? 'FULL_DAY' : part);
                }
            }
            out.set(m, { holidays: await holidaysFor(employee?.primary_branch_id ?? null), leave: days });
        }
        return out;
    }

    /** Per-day expected hours between two dates for one employee, with holidays marked (holiday hours are removed). */
    async calendar(employee: { id: string; organization_id: string; primary_branch_id: string | null; weekly_capacity_hours?: Prisma.Decimal | null }, from: Date, to: Date): Promise<DayInfo[]> {
        const settings = await this.settings(employee.organization_id);
        const [hours, holidays] = await Promise.all([
            this.weekdayHours(employee.id, from, employee.weekly_capacity_hours ? num(employee.weekly_capacity_hours) : Array.isArray(settings.default_schedule) && settings.default_schedule.length ? undefined : num(settings.default_weekly_hours)),
            this.holidays(employee.organization_id, employee.primary_branch_id, from, to),
        ]);
        const out: DayInfo[] = [];
        for (const d of eachDay(from, to)) {
            const base = hours[(d.getUTCDay() + 6) % 7];
            const holiday = holidays.get(isoDate(d)) ?? null;
            out.push({ date: d, hours: base, holiday });
        }
        return out;
    }

    /** Days between two dates inclusive. */
    static spanDays(from: Date, to: Date) {
        return Math.round((toDay(to).getTime() - toDay(from).getTime()) / DAY_MS) + 1;
    }

    static addDays = addDays;
}
