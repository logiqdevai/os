import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey, RecordEntityType } from 'generated/prisma';
import { TrashRegistry } from '@/shared/trash/trash.registry';
import { PeopleAccessService } from './common/people-access.service';
import { P } from './common/people.utils';

/** Directory-level name only (preferred name or the member's account name) — never the legal name or other personal data. */
const displayName = (r: { preferred_name?: string | null; employee_number?: string | null; membership?: { user?: { display_name?: string | null; first_name?: string | null; last_name?: string | null } | null } | null }) => {
    const u = r.membership?.user;
    return r.preferred_name || u?.display_name || [u?.first_name, u?.last_name].filter(Boolean).join(' ') || r.employee_number || '';
};

/**
 * Employee records in the People trash (shared/trash). Deleting an employee moves the HR record to the trash; the
 * membership stays. The daily clean-up (or "Delete forever") deletes the record with everything it owns (positions,
 * compensation, leave, attendance, reviews, documents … — FK cascade), plus its tags, custom field values and links.
 *
 * HR data is sensitive: the trash shows only the name, job title and department (no personal fields), and searches
 * only the preferred name, employee number and job title.
 */
@Injectable()
export class PeopleTrash implements OnModuleInit {
    constructor(
        private readonly registry: TrashRegistry,
        private readonly access: PeopleAccessService,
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
    }
}
