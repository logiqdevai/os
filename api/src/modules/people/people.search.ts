import { Injectable, OnModuleInit } from '@nestjs/common';
import { ModuleKey } from 'generated/prisma';
import { SearchRegistry } from '@/shared/search/search.registry';
import { PeopleAccessService } from './common/people-access.service';
import { P } from './common/people.utils';
import { containsText } from '@/shared/search/utils/contains-text.utils';

/** Employees in the global search (shared/search): name, job title, employee number and work email, in the caller's People scope (no personal data fields). */
@Injectable()
export class PeopleSearch implements OnModuleInit {
    constructor(
        private readonly registry: SearchRegistry,
        private readonly access: PeopleAccessService,
    ) { }

    onModuleInit() {
        this.registry.register({
            type: 'employee', module: ModuleKey.EMPLOYEES, label: 'Employee', plural: 'Employees', permissions: [P.read],
            delegate: (db) => db.employee,
            where: { deleted_at: null },
            fields: ['preferred_name', 'job_title', 'employee_number', 'work_email'],
            match: (q) => [{ membership: { user: { OR: [{ display_name: containsText(q) }, { first_name: containsText(q) }, { last_name: containsText(q) }, { email: containsText(q) }] } } }],
            is_exact: (r, q) => String(r.employee_number ?? '').toLowerCase() === q.toLowerCase(),
            select: { preferred_name: true, job_title: true, employee_number: true, membership: { select: { user: { select: { display_name: true, first_name: true, last_name: true, email: true } } } } },
            display: (r) => {
                const u = r.membership?.user;
                const name = r.preferred_name || u?.display_name || [u?.first_name, u?.last_name].filter(Boolean).join(' ') || u?.email || 'Employee';
                return { title: name, subtitle: [r.job_title, r.employee_number].filter(Boolean).join(' · ') || null };
            },
            scope: (ctx) => this.access.scopeWhere(ctx, P.read) as Record<string, unknown> | null,
            route: (r) => `/people/employees/${r.id}`,
        });
    }
}
