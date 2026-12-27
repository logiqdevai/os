import { DocumentScope, Prisma } from 'generated/prisma';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';

/** Same key as DOC_READ in documents.service (kept here so both services can use this rule without an import cycle). */
const DOC_READ = 'documents.documents.read';

/** Folders visible to the caller: organization-wide scope sees all; otherwise folders of their branches/teams/projects/customers. */
export function folderScopeWhere(ctx: OrgContext): Prisma.FolderWhereInput {
    const and: Prisma.FolderWhereInput[] = [];
    if (!ctx.can('employees.documents.read')) and.push({ NOT: { scope: DocumentScope.EMPLOYEE } });
    const scope = ctx.scopeOf(DOC_READ);
    if (scope && !scope.organization) {
        and.push({
            OR: [
                { scope: DocumentScope.ORGANIZATION },
                { branch_id: { in: scope.branch_ids } },
                { team_id: { in: scope.team_ids } },
                { project_id: { in: scope.project_ids } },
                { company_id: { in: scope.customer_ids } },
            ],
        });
    }
    return and.length ? { AND: and } : {};
}
