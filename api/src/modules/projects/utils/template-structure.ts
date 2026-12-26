import { BadRequestException } from '@nestjs/common';
import { Prisma, TaskPriority } from 'generated/prisma';
import { z } from 'zod';

/**
 * Project template structure (05 §37), stored as JSON on an immutable ProjectTemplateVersion. Offsets are whole days
 * from the project's planned start: milestones get `planned_date`, tasks get `due_date`. Tasks and deliverables point
 * at a milestone through its `key`.
 */
const offset = z.number().int().min(-3650).max(3650);
export const TemplateStructureSchema = z.object({
    milestones: z.array(z.object({
        key: z.string().trim().min(1).max(80),
        name: z.string().trim().min(1).max(200),
        description: z.string().max(5000).optional(),
        offset_days: offset.optional(),
        customer_visible: z.boolean().optional(),
        is_billing_milestone: z.boolean().optional(),
    })).max(200).default([]),
    workstreams: z.array(z.object({ name: z.string().trim().min(1).max(200), description: z.string().max(5000).optional() })).max(100).default([]),
    deliverables: z.array(z.object({
        name: z.string().trim().min(1).max(200),
        description: z.string().max(5000).optional(),
        milestone_key: z.string().max(80).optional(),
        customer_visible: z.boolean().optional(),
    })).max(200).default([]),
    tasks: z.array(z.object({
        title: z.string().trim().min(1).max(500),
        description: z.string().max(20000).optional(),
        milestone_key: z.string().max(80).optional(),
        priority: z.nativeEnum(TaskPriority).optional(),
        estimate_points: z.number().min(0).max(1000).optional(),
        /** Due date = planned start + offset_days. */
        offset_days: offset.optional(),
    })).max(500).default([]),
    checklists: z.array(z.object({
        name: z.string().trim().min(1).max(200),
        phase: z.string().max(40).optional(),
        items: z.array(z.union([
            z.string().trim().min(1).max(500),
            z.object({ title: z.string().trim().min(1).max(500), is_required: z.boolean().optional() }),
        ])).max(200).default([]),
    })).max(50).default([]),
});
export type TemplateStructure = z.infer<typeof TemplateStructureSchema>;

/** Validate a structure sent by REST / MCP; unknown milestone keys are dropped so instantiation never fails. */
export function parseTemplateStructure(input: unknown): TemplateStructure {
    const res = TemplateStructureSchema.safeParse(input ?? {});
    if (!res.success) {
        throw new BadRequestException({ message: 'Invalid template structure', code: 'invalid_template_structure', issues: res.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) });
    }
    const s = res.data;
    const keys = new Set(s.milestones.map((m) => m.key));
    if (keys.size !== s.milestones.length) throw new BadRequestException({ message: 'Milestone keys must be unique', code: 'invalid_template_structure' });
    const known = (k?: string) => (k && keys.has(k) ? k : undefined);
    return {
        ...s,
        tasks: s.tasks.map((t) => ({ ...t, milestone_key: known(t.milestone_key) })),
        deliverables: s.deliverables.map((d) => ({ ...d, milestone_key: known(d.milestone_key) })),
    };
}

const DAY = 24 * 60 * 60 * 1000;
const dayDiff = (from: Date, to: Date | null) => (to ? Math.round((Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()) - Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) / DAY) : undefined);
const opt = (v: string | null | undefined) => (v ? v : undefined);

/** Project rows needed to capture it as a template. */
export const PROJECT_TEMPLATE_SOURCE = {
    milestones: { orderBy: [{ sort_order: 'asc' }, { planned_date: 'asc' }] },
    workstreams: { orderBy: { sort_order: 'asc' } },
    deliverables: { orderBy: { sort_order: 'asc' } },
    checklists: { orderBy: { sort_order: 'asc' }, include: { items: { orderBy: { sort_order: 'asc' } } } },
    tasks: { where: { parent_task_id: null, archived_at: null, completed_at: null, cancelled_at: null }, orderBy: [{ rank: 'asc' }, { created_at: 'asc' }] },
} satisfies Prisma.ProjectInclude;
type ProjectSource = Prisma.ProjectGetPayload<{ include: typeof PROJECT_TEMPLATE_SOURCE }>;

/**
 * Capture a project's plan as a template structure: milestones, workstreams, deliverables, checklists and — only when
 * `includeTasks` — its open top-level tasks, with dates turned into day offsets from the project's start (planned start,
 * else actual start, else creation). Tasks are the project's own work, so they are left out by default.
 */
export function structureFromProject(p: ProjectSource, { includeTasks = false }: { includeTasks?: boolean } = {}): TemplateStructure {
    const start = p.planned_start ?? p.actual_start ?? p.created_at;
    const keyOf = new Map(p.milestones.map((m, i) => [m.id, `m${i + 1}`]));
    return {
        milestones: p.milestones.map((m) => ({
            key: keyOf.get(m.id)!, name: m.name, description: opt(m.description), offset_days: dayDiff(start, m.planned_date),
            customer_visible: m.customer_visible, is_billing_milestone: m.is_billing_milestone,
        })),
        workstreams: p.workstreams.map((w) => ({ name: w.name, description: opt(w.description) })),
        deliverables: p.deliverables.map((d) => ({ name: d.name, description: opt(d.description), milestone_key: d.milestone_id ? keyOf.get(d.milestone_id) : undefined, customer_visible: d.customer_visible })),
        tasks: (includeTasks ? p.tasks : []).map((t) => ({
            title: t.title, description: opt(t.description), milestone_key: t.milestone_id ? keyOf.get(t.milestone_id) : undefined,
            priority: t.priority, estimate_points: t.estimate_points !== null ? Number(t.estimate_points) : undefined, offset_days: dayDiff(start, t.due_date),
        })),
        checklists: p.checklists.map((c) => ({ name: c.name, phase: opt(c.phase), items: c.items.map((it) => ({ title: it.title, is_required: it.is_required })) })),
    };
}
