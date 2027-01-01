import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { PROJECT_READ, projectScopeWhere } from './utils/projects.utils';
import { SearchableType } from '@/shared/search/interfaces/search.interface';

const PROJECT = { project: { select: { id: true, name: true } } };
const projectRoute = (projectId: string, tab: string, focus?: string) => `/projects/${projectId}?tab=${tab}${focus ? `&focus=${focus}` : ''}`;

/**
 * Projects in the global search (shared/search): projects by name, code or description, and the content inside them
 * (milestones, deliverables, risks, issues) by title or description. Same scope as the project list
 * (projects.projects.read: branch, team, customer, project, owner or member).
 */
@Injectable()
export class ProjectsSearch implements OnModuleInit {
    constructor(private readonly registry: SearchRegistry) { }

    onModuleInit() {
        const M = ModuleKey.PROJECTS;
        const item = (t: Omit<SearchableType, 'module' | 'permissions' | 'org_where' | 'scope'>): SearchableType => ({
            ...t,
            module: M,
            permissions: [PROJECT_READ],
            org_where: (org) => ({ project: { organization_id: org, deleted_at: null } }),
            scope: (ctx) => ({ project: projectScopeWhere(ctx, PROJECT_READ) }),
            where: { deleted_at: null },
            weight: 0,
        });
        this.registry.registerMany([
            {
                type: 'project', module: M, label: 'Project', plural: 'Projects', permissions: [PROJECT_READ], weight: 3,
                delegate: (db) => db.project,
                where: { deleted_at: null },
                fields: ['name', 'code', 'description'],
                is_exact: (r, q) => !!r.code && String(r.code).toLowerCase() === q.toLowerCase(),
                select: { name: true, code: true, description: true, archived_at: true, company: { select: { name: true } }, status: { select: { name: true } } },
                display: (r) => ({ title: r.name, subtitle: [r.code, r.company?.name, r.archived_at ? 'Archived' : r.status?.name].filter(Boolean).join(' · ') || null }),
                snippet_fields: ['description'],
                scope: (ctx) => projectScopeWhere(ctx, PROJECT_READ),
                route: (r) => `/projects/${r.id}`,
            },
            item({
                type: 'project_milestone', label: 'Milestone', plural: 'Milestones', delegate: (db) => db.projectMilestone,
                fields: ['name', 'description'], select: { name: true, description: true, project_id: true, ...PROJECT },
                display: (r) => ({ title: r.name, subtitle: `Milestone · ${r.project?.name ?? ''}` }), snippet_fields: ['description'],
                route: (r) => projectRoute(r.project_id, 'milestones'),
            }),
            item({
                type: 'project_deliverable', label: 'Deliverable', plural: 'Deliverables', delegate: (db) => db.projectDeliverable,
                fields: ['name', 'description'], select: { name: true, description: true, project_id: true, ...PROJECT },
                display: (r) => ({ title: r.name, subtitle: `Deliverable · ${r.project?.name ?? ''}` }), snippet_fields: ['description'],
                route: (r) => projectRoute(r.project_id, 'deliverables'),
            }),
            item({
                type: 'project_risk', label: 'Risk', plural: 'Risks', delegate: (db) => db.projectRisk,
                fields: ['title', 'description', 'mitigation'], select: { title: true, description: true, mitigation: true, project_id: true, ...PROJECT },
                display: (r) => ({ title: r.title, subtitle: `Risk · ${r.project?.name ?? ''}` }), snippet_fields: ['description', 'mitigation'],
                route: (r) => projectRoute(r.project_id, 'raid'),
            }),
            item({
                type: 'project_issue', label: 'Issue', plural: 'Issues', delegate: (db) => db.projectIssue,
                fields: ['title', 'description', 'resolution'], select: { title: true, description: true, resolution: true, project_id: true, ...PROJECT },
                display: (r) => ({ title: r.title, subtitle: `Issue · ${r.project?.name ?? ''}` }), snippet_fields: ['description', 'resolution'],
                route: (r) => projectRoute(r.project_id, 'raid'),
            }),
        ]);
    }
}
