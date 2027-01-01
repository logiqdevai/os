import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, Prisma, RecordEntityType } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { PeopleAccessService } from './common/people-access.service';
import { P } from './common/people.utils';
import { PerformanceService } from './performance/performance.service';
import { TrashableType, TrashRow } from '@/shared/trash/interfaces/trash.interface';

/** Directory-level name only (preferred name or the member's account name) — never the legal name or other personal data. */
const displayName = (r: { preferred_name?: string | null; employee_number?: string | null; membership?: { user?: { display_name?: string | null; first_name?: string | null; last_name?: string | null } | null } | null }) => {
    const u = r.membership?.user;
    return r.preferred_name || u?.display_name || [u?.first_name, u?.last_name].filter(Boolean).join(' ') || r.employee_number || '';
};

/** Columns for the employee's directory-level name in a child row's subtitle. */
const EMPLOYEE_NAME_SELECT = {
    preferred_name: true, employee_number: true,
    membership: { select: { user: { select: { display_name: true, first_name: true, last_name: true } } } },
} as const;

/**
 * Employee records in the People trash (shared/trash). Deleting an employee moves the HR record to the trash; the
 * membership stays. The daily clean-up (or "Delete forever") deletes the record with everything it owns (positions,
 * compensation, leave, attendance, reviews, documents … — FK cascade), plus its tags, custom field values and links.
 *
 * HR data is sensitive: the trash shows only the name, job title and department (no personal fields), and searches
 * only the preferred name, employee number and job title.
 *
 * Content inside an employee record goes to the same trash: emergency contacts, languages, HR documents, HR notes,
 * goals and certifications. Each type is guarded by the key of its delete endpoint and reaches the same employees
 * (scope, or the caller's own record where the endpoint allows it); none comes back while its employee is in the
 * trash. Titles never include note bodies or personal fields beyond what the section shows.
 */
@Injectable()
export class PeopleTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly access: PeopleAccessService,
        private readonly prisma: PrismaService,
        private readonly performance: PerformanceService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'employee', module: ModuleKey.EMPLOYEES, entity_type: RecordEntityType.EMPLOYEE, event_prefix: 'employees.employee', label: 'Employee', plural: 'Employees',
            permissions: [P.delete],
            delegate: (db) => db.employee,
            select: {
                preferred_name: true, employee_number: true, job_title: true,
                department: { select: { name: true } },
                membership: { select: { user: { select: { display_name: true, first_name: true, last_name: true } } } },
            },
            display: (r) => ({ title: displayName(r as Parameters<typeof displayName>[0]), subtitle: [r.job_title, r.department?.name].filter(Boolean).join(' · ') || null }),
            search: ['preferred_name', 'employee_number', 'job_title'],
            // Same reach as the delete endpoint (employeeOrThrow with employees.employees.delete): branch / team / organization scope.
            scope: (ctx) => this.access.scopeWhereIncludingTrash(ctx, P.delete),
            route: (id) => `/people/employees/${id}`,
            purge: async (_ctx, row, db) => { await db.employee.delete({ where: { id: row.id } }); },
        });

        const M = ModuleKey.EMPLOYEES;
        const viaEmployee = (org: string) => ({ employee: { organization_id: org } });
        const restorable = (_ctx: OrgContext, row: TrashRow) => this.assertEmployeeLive(row.employee_id);
        const of = (r: TrashRow) => displayName(r.employee ?? {}) || null;
        /** Employees the delete endpoint reaches: `key` in scope, or the caller's own record with `ownKey`. */
        const reach = (ctx: OrgContext, key: string, ownKey?: string) => ({ employee: this.access.readWhere(ctx, key, ownKey) });
        const child = (t: Omit<TrashableType, 'module' | 'select' | 'assertRestorable'> & { select: Record<string, unknown> }): TrashableType => ({
            ...t, module: M, select: { ...t.select, employee_id: true, employee: { select: EMPLOYEE_NAME_SELECT } }, assertRestorable: restorable,
        });

        this.registry.registerMany([
            child({
                type: 'employee_emergency_contact', event_prefix: 'employees.emergency_contact', label: 'Emergency contact', plural: 'Emergency contacts',
                permissions: [P.personalManage, P.profileOwn],
                delegate: (db) => db.employeeEmergencyContact,
                org_where: viaEmployee,
                select: { name: true, relationship: true },
                display: (r) => ({ title: r.name, subtitle: [r.relationship, of(r)].filter(Boolean).join(' · ') || null }),
                search: ['name'],
                scope: (ctx) => reach(ctx, P.personalManage, P.profileOwn),
                // Another contact may have become primary meanwhile.
                restore_data: { is_primary: false },
                purge: async (_ctx, row, db) => { await db.employeeEmergencyContact.delete({ where: { id: row.id } }); },
            }),
            child({
                type: 'employee_language', event_prefix: 'employees.language', label: 'Language', plural: 'Languages',
                permissions: [P.update, P.profileOwn],
                delegate: (db) => db.employeeLanguage,
                org_where: viaEmployee,
                select: { language: true, proficiency: true },
                display: (r) => ({ title: String(r.language).toUpperCase(), subtitle: [String(r.proficiency).toLowerCase().replace(/_/g, ' '), of(r)].filter(Boolean).join(' · ') }),
                search: ['language'],
                scope: (ctx) => reach(ctx, P.update, P.profileOwn),
                purge: async (_ctx, row, db) => { await db.employeeLanguage.delete({ where: { id: row.id } }); },
            }),
            child({
                type: 'employee_document', event_prefix: 'employees.document', label: 'HR document', plural: 'HR documents',
                permissions: [P.docsManage],
                delegate: (db) => db.employeeDocument,
                select: { title: true, category: true },
                display: (r) => ({ title: r.title, subtitle: [String(r.category).toLowerCase().replace(/_/g, ' '), of(r)].filter(Boolean).join(' · ') }),
                search: ['title'],
                scope: (ctx) => reach(ctx, P.docsManage),
                // The stored file is a Files (17) document with its own trash; only the HR record goes here.
                purge: async (_ctx, row, db) => { await db.employeeDocument.delete({ where: { id: row.id } }); },
            }),
            child({
                type: 'employee_hr_note', event_prefix: 'employees.hr_note', label: 'HR note', plural: 'HR notes',
                permissions: [P.notesManage],
                delegate: (db) => db.employeeHrNote,
                select: { title: true, category: true },
                display: (r) => ({ title: r.title || `${String(r.category).toLowerCase().replace(/_/g, ' ')} note`, subtitle: of(r) }),
                search: ['title'],
                // Like the notes list: notes restricted to named members only reach them and the author.
                scope: (ctx) => ({
                    ...reach(ctx, P.notesManage),
                    OR: [
                        { restricted_to_membership_ids: { isEmpty: true } },
                        { restricted_to_membership_ids: { has: ctx.membership_id ?? '__none__' } },
                        { author_membership_id: ctx.membership_id ?? '__none__' },
                    ],
                } satisfies Prisma.EmployeeHrNoteWhereInput),
                purge: async (_ctx, row, db) => { await db.employeeHrNote.delete({ where: { id: row.id } }); },
            }),
            child({
                type: 'performance_goal', event_prefix: 'employees.goal', label: 'Goal', plural: 'Goals',
                permissions: [P.perfManage, P.perfReadOwn],
                delegate: (db) => db.performanceGoal,
                select: { title: true, kind: true },
                display: (r) => ({ title: r.title, subtitle: [String(r.kind).toLowerCase().replace(/_/g, ' '), of(r)].filter(Boolean).join(' · ') }),
                search: ['title'],
                scope: (ctx) => this.performance.goalTrashScope(ctx),
                custom: { restore: (ctx, id) => this.performance.restoreGoalFromTrash(ctx, id) },
                // Check-ins cascade; feedback and child goals keep their rows without the link.
                purge: async (_ctx, row, db) => { await db.performanceGoal.delete({ where: { id: row.id } }); },
            }),
            child({
                type: 'employee_certification', event_prefix: 'employees.certification', label: 'Certification', plural: 'Certifications',
                permissions: [P.skillsManage, P.profileOwn],
                delegate: (db) => db.employeeCertification,
                org_where: viaEmployee,
                select: { name: true, issuer: true },
                display: (r) => ({ title: r.name, subtitle: [r.issuer, of(r)].filter(Boolean).join(' · ') || null }),
                search: ['name', 'issuer'],
                scope: (ctx) => reach(ctx, P.skillsManage, P.profileOwn),
                purge: async (_ctx, row, db) => { await db.employeeCertification.delete({ where: { id: row.id } }); },
            }),
        ]);
    }

    /** Content of an employee comes back only with the employee. */
    private async assertEmployeeLive(employeeId: string) {
        const trashed = await this.prisma.employee.count({ where: { id: employeeId, deleted_at: { not: null } } });
        if (trashed) throw new ConflictException({ message: 'Restore the employee first', code: 'parent_in_trash' });
    }
}
