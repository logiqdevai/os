import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, ProjectChangeRequestStatus, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { ProjectsService } from './services/projects.service';
import { projectScopeWhere } from './utils/projects.utils';
import { TrashableType, TrashDb, TrashRow } from '@/shared/trash/interfaces/trash.interface';

/** Change requests in these states are the approved scope / budget record of the project and stay. */
const DECIDED_CHANGE_REQUEST: ProjectChangeRequestStatus[] = [ProjectChangeRequestStatus.APPROVED, ProjectChangeRequestStatus.SCHEDULED, ProjectChangeRequestStatus.IMPLEMENTED];

/** Columns every project item needs in the trash: its project (subtitle, restore guard). */
const PROJECT_SELECT = { project_id: true, project: { select: { name: true, deleted_at: true } } };

type ItemSpec = Pick<TrashableType, 'type' | 'event_prefix' | 'label' | 'plural' | 'permissions' | 'delegate' | 'select' | 'display' | 'search'> & Partial<TrashableType>;

const humanize = (value: string | null | undefined) => (value ? value.charAt(0) + value.slice(1).toLowerCase().replace(/_/g, ' ') : '');

/**
 * Projects in the Projects trash (shared/trash). Deleting a project moves it to the trash, with its tasks unless the
 * caller kept them (see ProjectsService.remove); a restore brings those tasks back. The daily clean-up (or "Delete
 * forever") deletes the project like the old delete did: its trashed tasks, then the project (milestones, RAID items,
 * governance … cascade; time entries, invoices and other records that point at it lose the project).
 *
 * The content people write inside a project goes to the same trash: milestones, workstreams, deliverables, risks,
 * issues, decisions, status updates, change requests, gates, reviews, checklists (with their items) and handovers.
 * Links stay in place while an item is in the trash (tasks keep their milestone, deliverables their milestone) so a
 * restore is complete; the purge deletes the row and the schema clears or cascades what pointed at it. Each item is
 * restored only while its project is live. Dependencies, allocations and checklist items are links and stay hard-deleted.
 */
@Injectable()
export class ProjectsTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly projects: ProjectsService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'project', module: ModuleKey.PROJECTS, entity_type: RecordEntityType.PROJECT, event_prefix: 'projects.project', label: 'Project', plural: 'Projects',
            permissions: ['projects.projects.delete'],
            delegate: (db) => db.project,
            select: { name: true, code: true, company: { select: { name: true } } },
            display: (r) => ({ title: r.name, subtitle: [r.code, r.company?.name].filter(Boolean).join(' · ') || null }),
            search: ['name', 'code'],
            scope: (ctx) => projectScopeWhere(ctx, 'projects.projects.delete'),
            route: (id) => `/projects/${id}`,
            custom: { restore: (ctx, id) => this.projects.restoreFromTrash(ctx, id) },
            purge: (ctx, row, db) => this.projects.purgeFromTrash(ctx, row, db),
        });

        this.registry.registerMany([
            this.item({
                type: 'project_milestone', entity_type: RecordEntityType.PROJECT_MILESTONE, event_prefix: 'projects.milestone', label: 'Milestone', plural: 'Milestones',
                permissions: ['projects.milestones.manage'], delegate: (db) => db.projectMilestone,
                select: { name: true }, display: (r) => ({ title: r.name, subtitle: r.project?.name ?? null }), search: ['name'],
            }),
            this.item({
                type: 'project_workstream', event_prefix: 'projects.workstream', label: 'Workstream', plural: 'Workstreams',
                permissions: ['projects.workstreams.manage'], delegate: (db) => db.projectWorkstream,
                select: { name: true }, display: (r) => ({ title: r.name, subtitle: r.project?.name ?? null }), search: ['name'],
            }),
            this.item({
                type: 'project_deliverable', event_prefix: 'projects.deliverable', label: 'Deliverable', plural: 'Deliverables',
                permissions: ['projects.deliverables.manage'], delegate: (db) => db.projectDeliverable,
                select: { name: true, status: true }, display: (r) => ({ title: r.name, subtitle: [r.project?.name, humanize(r.status)].filter(Boolean).join(' · ') }), search: ['name'],
            }),
            this.item({
                type: 'project_risk', event_prefix: 'projects.risk', label: 'Risk', plural: 'Risks',
                permissions: ['projects.risks.manage'], delegate: (db) => db.projectRisk,
                select: { title: true, severity: true }, display: (r) => ({ title: r.title, subtitle: [r.project?.name, `${humanize(r.severity)} severity`].filter(Boolean).join(' · ') }), search: ['title'],
            }),
            this.item({
                type: 'project_issue', event_prefix: 'projects.issue', label: 'Issue', plural: 'Issues and blockers',
                permissions: ['projects.issues.manage'], delegate: (db) => db.projectIssue,
                select: { title: true, kind: true }, display: (r) => ({ title: r.title, subtitle: [r.project?.name, humanize(r.kind)].filter(Boolean).join(' · ') }), search: ['title'],
            }),
            this.item({
                type: 'project_decision', event_prefix: 'projects.decision', label: 'Decision', plural: 'Decisions',
                permissions: ['projects.issues.manage'], delegate: (db) => db.projectDecision,
                select: { title: true }, display: (r) => ({ title: r.title, subtitle: r.project?.name ?? null }), search: ['title'],
            }),
            this.item({
                type: 'project_status_update', event_prefix: 'projects.status_update', label: 'Status update', plural: 'Status updates',
                permissions: ['projects.status_updates.publish'], delegate: (db) => db.projectStatusUpdate,
                select: { summary: true, published_at: true },
                display: (r) => ({ title: r.summary?.length > 80 ? `${r.summary.slice(0, 80)}…` : r.summary, subtitle: [r.project?.name, r.published_at ? null : 'Draft'].filter(Boolean).join(' · ') }),
                search: ['summary'],
            }),
            this.item({
                type: 'project_change_request', entity_type: RecordEntityType.PROJECT_CHANGE_REQUEST, event_prefix: 'projects.change_request', label: 'Change request', plural: 'Change requests',
                permissions: ['projects.change_requests.manage'], delegate: (db) => db.projectChangeRequest,
                select: { number: true, title: true, status: true }, display: (r) => ({ title: `CR-${r.number} ${r.title}`, subtitle: r.project?.name ?? null }), search: ['title'],
                // Approved / scheduled / implemented change requests are the project's agreed scope and budget record.
                assertTrashable: (_ctx, row) => {
                    if (DECIDED_CHANGE_REQUEST.includes(row.status)) {
                        throw new ConflictException({ message: 'Approved change requests are part of the project record and cannot be deleted. Cancel it instead.', code: 'change_request_decided' });
                    }
                },
            }),
            this.item({
                type: 'project_gate', event_prefix: 'projects.gate', label: 'Gate', plural: 'Gates',
                permissions: ['projects.projects.update'], delegate: (db) => db.projectGate,
                select: { name: true, status: true }, display: (r) => ({ title: r.name, subtitle: [r.project?.name, humanize(r.status)].filter(Boolean).join(' · ') }), search: ['name'],
            }),
            this.item({
                type: 'project_review', event_prefix: 'projects.review', label: 'Review', plural: 'Reviews',
                permissions: ['projects.projects.update'], delegate: (db) => db.projectReview,
                select: { title: true, type: true }, display: (r) => ({ title: r.title, subtitle: [r.project?.name, humanize(r.type)].filter(Boolean).join(' · ') }), search: ['title'],
            }),
            this.item({
                type: 'project_checklist', event_prefix: 'projects.checklist', label: 'Checklist', plural: 'Checklists',
                permissions: ['projects.projects.update'], delegate: (db) => db.projectChecklist,
                select: { name: true, _count: { select: { items: true } } },
                display: (r) => ({ title: r.name, subtitle: [r.project?.name, `${r._count?.items ?? 0} item${r._count?.items === 1 ? '' : 's'}`].filter(Boolean).join(' · ') }),
                search: ['name'],
            }),
            this.item({
                type: 'project_handover', event_prefix: 'projects.handover', label: 'Handover', plural: 'Handovers',
                permissions: ['projects.projects.update'], delegate: (db) => db.projectHandover,
                select: { type: true, status: true }, display: (r) => ({ title: `${humanize(r.type)} handover`, subtitle: [r.project?.name, humanize(r.status)].filter(Boolean).join(' · ') }), search: ['type'],
            }),
        ]);
    }

    /**
     * A project item: reaches its organization through the project, scoped by the same project access as its delete
     * endpoint, restorable only while the project is live, purged like the old delete (the schema cascades its own rows
     * and clears links that pointed at it).
     */
    private item(spec: ItemSpec): TrashableType {
        const key = spec.permissions[0];
        return {
            module: ModuleKey.PROJECTS,
            org_where: (org) => ({ project: { organization_id: org } }),
            scope: (ctx: OrgContext) => ({ project: projectScopeWhere(ctx, key) }),
            assertRestorable: (_ctx: OrgContext, row: TrashRow) => {
                if (row.project?.deleted_at) throw new ConflictException({ message: `This ${spec.label.toLowerCase()}'s project is in the trash. Restore the project first.`, code: 'parent_in_trash' });
            },
            purge: async (_ctx: OrgContext, row: TrashRow, db: TrashDb) => {
                await spec.delegate(db).delete({ where: { id: row.id } });
            },
            ...spec,
            select: { ...PROJECT_SELECT, ...spec.select },
        };
    }
}
