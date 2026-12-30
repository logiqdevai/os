import { BadRequestException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma, RecordEntityType, ScheduledJobKind, ScheduledJobStatus } from 'generated/prisma';
import { z } from 'zod';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { AuditService } from '@/shared/audit/audit.service';
import { EventsService } from '@/shared/events/events.service';
import { AuthorizationService } from '@/shared/authorization/authorization.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { JobHandlerContext, JobHandlerRegistry } from '@/modules/automation/jobs/job-handler.registry';
import { SchedulerService } from '@/modules/automation/jobs/scheduler.service';
import { TasksService } from './tasks.service';
import { serializeRef, TASK_REF_SELECT } from '../utils/task-serialize.utils';
import {
    addDaysYmd,
    cronFor,
    describeRule,
    isOccurrence,
    isValidTimezone,
    nextOccurrences,
    normalizeRule,
    RECURRENCE_HANDLER,
    recurrenceJobKey,
    TaskRecurrenceRule,
    TaskRecurrenceRuleSchema,
    ymdInZone,
} from '../utils/task-recurrence.utils';

/** What the scheduled job carries between runs. */
interface RecurrencePayload {
    task_id: string;
    rule: TaskRecurrenceRule;
    /** Copies created so far (for the "after N times" end). */
    generated: number;
    /** Who set the repetition: copies are created under their permissions (20 §4 run-as). */
    membership_id: string | null;
    service_account_id: string | null;
}

const ymdOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000);

/** HH:MM now in a timezone. */
function timeInZone(at: Date, timezone: string) {
    try {
        return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
    } catch {
        return at.toISOString().slice(11, 16);
    }
}

/**
 * 06 §3 recurring tasks. The repeat rule of a task is a 20 §7 ScheduledJob (module TASKS, key `tasks.recurrence.<id>`)
 * hosted by the Automation Engine's scheduler: it runs, retries and logs every tick (Automation › Jobs). On each due day
 * the handler creates a copy of the task (title, description, type, priority, team, project, assignees, labels,
 * checklist, estimate) due that day, linked through `Task.recurring_template_task_id`. Copies of a copy are never made:
 * a copy points at the original, and editing or stopping the repetition from a copy acts on the original.
 */
@Injectable()
export class TaskRecurrenceService implements OnModuleInit {
    constructor(
        private readonly prisma: PrismaService,
        private readonly audit: AuditService,
        private readonly events: EventsService,
        private readonly authorization: AuthorizationService,
        private readonly tasks: TasksService,
        private readonly scheduler: SchedulerService,
        private readonly handlers: JobHandlerRegistry,
    ) { }

    onModuleInit() {
        this.handlers.register({
            key: RECURRENCE_HANDLER,
            module: ModuleKey.TASKS,
            name: 'Create the next copy of a repeating task',
            description: 'Runs on the days of a task repeat rule and creates the next copy of the task, due that day.',
            run: (ctx) => this.runOccurrence(ctx),
        });
    }

    private findJob(organizationId: string, taskId: string) {
        return this.prisma.scheduledJob.findUnique({ where: { organization_id_module_key: { organization_id: organizationId, module: ModuleKey.TASKS, key: recurrenceJobKey(taskId) } } });
    }

    /** The task that owns the series: the task itself, or the original when `idOrKey` is a copy. Checks `key` on it. */
    private async series(ctx: OrgContext, idOrKey: string, key: string) {
        const task = await this.tasks.assertAccess(ctx, idOrKey, key);
        const row = await this.prisma.task.findUniqueOrThrow({ where: { id: task.id }, select: { recurring_template_task_id: true, archived_at: true } });
        if (!row.recurring_template_task_id) return { ...task, archived_at: row.archived_at, copy_of: null as string | null };
        const original = await this.tasks.assertAccess(ctx, row.recurring_template_task_id, key);
        const orig = await this.prisma.task.findUniqueOrThrow({ where: { id: original.id }, select: { archived_at: true } });
        return { ...original, archived_at: orig.archived_at, copy_of: task.id };
    }

    /** Repeat rule of a task (or of its original when it is a copy), the next due days and the last run. */
    async get(ctx: OrgContext, idOrKey: string) {
        const task = await this.tasks.assertAccess(ctx, idOrKey);
        const row = await this.prisma.task.findUniqueOrThrow({ where: { id: task.id }, select: { recurring_template_task_id: true, recurring_template: { select: TASK_REF_SELECT } } });
        const seriesId = row.recurring_template_task_id ?? task.id;
        const template = row.recurring_template ? serializeRef(row.recurring_template) : null;
        if (row.recurring_template_task_id) {
            // A copy whose original the caller cannot reach still says it is a copy, without the rule.
            const reachable = await this.tasks.assertAccess(ctx, seriesId).then(() => true, () => false);
            if (!reachable) return { task_id: seriesId, template, rule: null };
        }
        const [job, copies, original] = await Promise.all([
            this.findJob(ctx.organization_id, seriesId),
            this.prisma.task.count({ where: { recurring_template_task_id: seriesId } }),
            this.prisma.task.findUniqueOrThrow({ where: { id: seriesId }, select: { due_date: true } }),
        ]);
        if (!job) return { task_id: seriesId, template, rule: null, copies };
        const payload = job.payload as unknown as RecurrencePayload;
        const rule = payload.rule;
        const now = new Date();
        const today = ymdInZone(now, rule.timezone);
        const from = timeInZone(now, rule.timezone) >= rule.time ? addDaysYmd(today, 1) : today;
        const remaining = rule.count ? rule.count - (payload.generated ?? 0) : null;
        const originalDue = ymdOf(original.due_date);
        const active = job.status === ScheduledJobStatus.ACTIVE;
        return {
            task_id: seriesId,
            template,
            rule,
            summary: describeRule(rule),
            status: job.status,
            active,
            generated: payload.generated ?? 0,
            copies,
            next_occurrences: active ? nextOccurrences(rule, from, 6, remaining === null ? null : remaining + 1).filter((d) => d !== originalDue).slice(0, 5) : [],
            last_run_at: job.last_run_at,
            last_run_status: job.last_run_status,
            last_error: job.last_error,
            job_id: job.id,
        };
    }

    /** Set or replace the repeat rule. Needs tasks.tasks.update on the task and tasks.tasks.create (copies are new tasks). */
    async set(ctx: OrgContext, idOrKey: string, input: z.input<typeof TaskRecurrenceRuleSchema>) {
        if (!ctx.can('tasks.tasks.create')) throw new ForbiddenException({ message: 'Repeating a task creates new tasks: it needs tasks.tasks.create', code: 'permission_denied' });
        const parsed = TaskRecurrenceRuleSchema.safeParse(input);
        if (!parsed.success) throw new BadRequestException({ message: parsed.error.issues[0]?.message ?? 'Invalid repeat rule', code: 'task_recurrence_invalid', errors: parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) });
        const task = await this.series(ctx, idOrKey, 'tasks.tasks.update');
        if (task.archived_at) throw new BadRequestException({ message: 'Restore the task before repeating it', code: 'task_archived' });
        const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: ctx.organization_id }, select: { default_timezone: true } });
        const timezone = parsed.data.timezone ?? org.default_timezone ?? 'UTC';
        if (!isValidTimezone(timezone)) throw new BadRequestException({ message: `Unknown timezone "${timezone}"`, code: 'task_recurrence_invalid' });
        const rule = normalizeRule(parsed.data, timezone);

        const existing = await this.findJob(ctx.organization_id, task.id);
        const before = existing ? (existing.payload as unknown as RecurrencePayload) : null;
        const generated = before?.generated ?? 0;
        if (rule.count && generated >= rule.count) {
            throw new BadRequestException({ message: `${generated} copies were already created: set a higher count`, code: 'task_recurrence_count_reached' });
        }
        if (!nextOccurrences(rule, ymdInZone(new Date(), timezone), 1).length) {
            throw new BadRequestException({ message: 'This rule has no future day: check the start and end dates', code: 'task_recurrence_no_future' });
        }
        const payload: RecurrencePayload = { task_id: task.id, rule, generated, membership_id: ctx.membership_id ?? null, service_account_id: ctx.service_account_id ?? null };
        await this.scheduler.ensureJob({
            organization_id: ctx.organization_id,
            module: ModuleKey.TASKS,
            key: recurrenceJobKey(task.id),
            name: `Repeat ${task.identifier}`,
            description: `${describeRule(rule)} — ${task.title}`.slice(0, 500),
            handler: RECURRENCE_HANDLER,
            kind: ScheduledJobKind.CRON,
            cron_expression: cronFor(rule),
            timezone,
            payload: payload as unknown as Record<string, unknown>,
            status: ScheduledJobStatus.ACTIVE,
        });
        await this.audit.record(ctx, 'task.recurrence_set', { resource_type: 'task', resource_id: task.id, metadata: { identifier: task.identifier, before: before?.rule ?? null, after: rule } });
        this.events.publish(ctx, {
            event_key: 'tasks.task.recurrence_set', module: ModuleKey.TASKS, entity_type: RecordEntityType.TASK, entity_id: task.id,
            payload: { identifier: task.identifier, title: task.title, rule, summary: describeRule(rule) },
        });
        return this.get(ctx, task.id);
    }

    /** Stop repeating. Copies already created stay. */
    async stop(ctx: OrgContext, idOrKey: string) {
        const task = await this.series(ctx, idOrKey, 'tasks.tasks.update');
        const job = await this.findJob(ctx.organization_id, task.id);
        if (!job) throw new NotFoundException({ message: 'This task does not repeat', code: 'task_recurrence_not_found' });
        this.scheduler.unschedule(job.id);
        await this.prisma.scheduledJob.delete({ where: { id: job.id } });
        const rule = (job.payload as unknown as RecurrencePayload).rule;
        await this.audit.record(ctx, 'task.recurrence_stopped', { resource_type: 'task', resource_id: task.id, metadata: { identifier: task.identifier, before: rule, after: null } });
        this.events.publish(ctx, { event_key: 'tasks.task.recurrence_stopped', module: ModuleKey.TASKS, entity_type: RecordEntityType.TASK, entity_id: task.id, payload: { identifier: task.identifier, title: task.title } });
        return this.get(ctx, task.id);
    }

    // ---------------------------------------------------------------------------------------------
    // Job handler
    // ---------------------------------------------------------------------------------------------

    /** One tick of a repeat rule: create the copy for the day when it is due (idempotent per day). */
    private async runOccurrence(job: JobHandlerContext) {
        const payload = job.payload as unknown as RecurrencePayload;
        const organizationId = job.job.organization_id;
        if (!organizationId || !payload?.task_id || !payload.rule) throw Object.assign(new Error('Invalid repeat job payload'), { code: 'invalid_payload' });
        const rule = payload.rule;
        const template = await this.prisma.task.findFirst({
            where: { id: payload.task_id, organization_id: organizationId },
            include: { labels: { select: { label_id: true } }, assignees: { select: { membership_id: true } }, checklist_items: { orderBy: [{ sort_order: 'asc' }, { id: 'asc' }], select: { title: true } } },
        });
        if (!template) {
            // In the trash: skip the runs (the rule comes back with a restore; the purge deletes it).
            const trashed = await this.prisma.task.findFirst({ where: { id: payload.task_id, organization_id: organizationId, deleted_at: { not: null } }, select: { id: true } });
            if (trashed) return { skipped: 'task_in_trash' };
            // The original was deleted (e.g. with its project): the series ends.
            this.scheduler.unschedule(job.job.id);
            await this.prisma.scheduledJob.update({ where: { id: job.job.id }, data: { status: ScheduledJobStatus.DISABLED, last_error: 'The repeating task was deleted' } });
            return { skipped: 'task_deleted' };
        }
        if (template.archived_at) return { skipped: 'task_archived' };

        const day = ymdInZone(job.scheduled_for, rule.timezone);
        if (!isOccurrence(rule, day)) return { skipped: 'not_due', day };
        if (ymdOf(template.due_date) === day) return { skipped: 'original_due_that_day', day };
        const generated = payload.generated ?? 0;
        if (rule.count && generated >= rule.count) {
            await this.complete(job.job.id);
            return { skipped: 'count_reached' };
        }
        const dueDate = new Date(`${day}T00:00:00Z`);
        const existing = await this.prisma.task.findFirst({ where: { recurring_template_task_id: template.id, due_date: dueDate }, select: { id: true } });
        if (existing) return { skipped: 'already_created', task_id: existing.id, day };

        const ctx = await this.authorization.contextFor({ organization_id: organizationId, membership_id: payload.membership_id, service_account_id: payload.service_account_id, channel: 'automation' });
        const span = template.start_date && template.due_date ? daysBetween(ymdOf(template.start_date)!, ymdOf(template.due_date)!) : null;
        const canAssign = ctx.can('tasks.tasks.assign');
        const assignees = template.assignees.map((a) => a.membership_id).filter((id) => canAssign || id === ctx.membership_id);
        const copy = await this.tasks.create(
            ctx,
            {
                title: template.title,
                description: template.description ?? undefined,
                team_id: template.team_id ?? undefined,
                project_id: template.project_id,
                workstream_id: template.workstream_id,
                milestone_id: template.milestone_id,
                type_id: template.type_id,
                priority: template.priority,
                assignee_ids: assignees,
                label_ids: template.labels.map((l) => l.label_id),
                estimate_points: template.estimate_points !== null ? Number(template.estimate_points) : null,
                estimate_hours: template.estimate_hours !== null ? Number(template.estimate_hours) : null,
                customer_visible: template.customer_visible,
                start_date: span !== null && span >= 0 ? addDaysYmd(day, -span) : null,
                due_date: day,
                checklist: template.checklist_items.map((c) => c.title),
            },
            { recurring_template_task_id: template.id },
        );

        const nextGenerated = generated + 1;
        const done = (!!rule.count && nextGenerated >= rule.count) || (!!rule.ends_on && !nextOccurrences(rule, addDaysYmd(day, 1), 1).length);
        await this.prisma.scheduledJob.update({
            where: { id: job.job.id },
            data: { payload: { ...payload, generated: nextGenerated } as unknown as Prisma.InputJsonValue },
        });
        if (done) await this.complete(job.job.id);
        this.events.publish(ctx, {
            event_key: 'tasks.task.recurrence_created', module: ModuleKey.TASKS, entity_type: RecordEntityType.TASK, entity_id: copy.id,
            payload: { identifier: copy.identifier, title: copy.title, due_date: day, recurring_template_task_id: template.id },
        });
        return { task_id: copy.id, identifier: copy.identifier, day, series_completed: done };
    }

    /** The rule has no more days (end date or count reached): the job is kept as COMPLETED for its history. */
    private async complete(jobId: string) {
        this.scheduler.unschedule(jobId);
        await this.prisma.scheduledJob.update({ where: { id: jobId }, data: { status: ScheduledJobStatus.COMPLETED, next_run_at: null } });
    }
}
