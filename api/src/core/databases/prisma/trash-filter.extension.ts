import { Prisma } from 'generated/prisma';

/**
 * Models whose trashed rows (`deleted_at` set) are hidden from every read unless the query names `deleted_at` itself.
 * The trash (shared/trash) is the only place that reads them on purpose: it always filters `deleted_at` explicitly.
 *
 * Docs pages and spaces, files, folders, boards, ledger records and time entries had a soft delete before the shared
 * trash existed and filter `deleted_at` in their own queries, so they are not listed here.
 */
export const TRASH_FILTERED_MODELS = new Set<string>([
    'CrmCompany', 'CrmContact', 'CrmLead', 'CrmDeal',
    'Proposal', 'ProposalTemplate',
    'Contract',
    'Project',
    'Task',
    'Invoice',
    'Employee',
    'Campaign', 'CommTemplate', 'Segment', 'CommRecipientList',
    'Ticket', 'KnowledgeArticle', 'SupportCannedResponse',
    'CalendarEvent',
    'AutomationRule',
    // Content inside records
    'CrmActivity', 'CrmNote',
    'ContractObligation',
    'ProjectMilestone', 'ProjectWorkstream', 'ProjectDeliverable', 'ProjectRisk', 'ProjectIssue', 'ProjectDecision',
    'ProjectStatusUpdate', 'ProjectChangeRequest', 'ProjectGate', 'ProjectReview', 'ProjectChecklist', 'ProjectHandover',
    'SupportIncident',
    'CustomForm', 'WikiPoll',
    'BoardFolder',
    'EmployeeEmergencyContact', 'EmployeeLanguage', 'EmployeeDocument', 'EmployeeHrNote', 'PerformanceGoal', 'EmployeeCertification',
    'LedgerBudget',
]);

const TOP_LEVEL_READS = new Set(['findMany', 'findFirst', 'findFirstOrThrow', 'findUnique', 'findUniqueOrThrow', 'count', 'aggregate', 'groupBy']);

type Relation = { type: string; isList: boolean };
/** model → relation field → target model (from the generated client's datamodel). */
const RELATIONS = new Map<string, Map<string, Relation>>(
    Prisma.dmmf.datamodel.models.map((m) => [
        m.name,
        new Map(m.fields.filter((f) => f.kind === 'object').map((f) => [f.name, { type: f.type, isList: f.isList }])),
    ]),
);

type Args = Record<string, any>;
const has = (o: unknown, key: string) => !!o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, key);
const isObject = (v: unknown): v is Args => !!v && typeof v === 'object' && !Array.isArray(v);

/** `where` plus `deleted_at: null`, unless the caller already decided about `deleted_at` (`undefined` = no filter). */
function liveWhere(where: unknown): Args {
    if (has(where, 'deleted_at')) return where as Args;
    return { ...(isObject(where) ? where : {}), deleted_at: null };
}

/** A to-many relation read (`include: { contacts: true }`) only returns live rows of a trash-filtered model. */
function scopeRelation(value: unknown): unknown {
    if (value === true) return { where: { deleted_at: null } };
    if (isObject(value)) return { ...value, where: liveWhere(value.where) };
    return value;
}

/** Walk `include` / `select` (and `_count.select`) and filter every to-many relation that points at a trash-filtered model. */
function scopeNested(model: string, args: Args): Args {
    let next = args;
    for (const key of ['include', 'select'] as const) {
        const tree = args[key];
        if (!isObject(tree)) continue;
        const relations = RELATIONS.get(model);
        const scoped: Args = { ...tree };
        for (const [field, value] of Object.entries(tree)) {
            if (field === '_count') {
                if (isObject(value) && isObject(value.select)) {
                    const counts: Args = { ...value.select };
                    for (const [rel, v] of Object.entries(value.select)) {
                        const target = relations?.get(rel);
                        if (target?.isList && TRASH_FILTERED_MODELS.has(target.type) && v) counts[rel] = scopeRelation(v);
                    }
                    scoped._count = { ...value, select: counts };
                }
                continue;
            }
            const target = relations?.get(field);
            if (!target || !value) continue;
            let v: unknown = value;
            if (target.isList && TRASH_FILTERED_MODELS.has(target.type)) v = scopeRelation(v);
            if (isObject(v)) v = scopeNested(target.type, v);
            scoped[field] = v;
        }
        next = { ...next, [key]: scoped };
    }
    return next;
}

/**
 * Prisma client extension: reads never return trashed rows of the models above (top-level `where`, and to-many
 * relations in `include` / `select` / `_count`). A query that names `deleted_at` (`{ not: null }` for the trash,
 * `undefined` to read both) is left as written. To-one relations (a task's project) still resolve to a trashed row,
 * which is what the record pointing at it needs to show its link.
 */
export const trashFilterExtension = Prisma.defineExtension({
    name: 'trash-filter',
    query: {
        $allModels: {
            $allOperations({ model, operation, args, query }) {
                let next: Args = (args as unknown as Args | undefined) ?? {};
                if (TRASH_FILTERED_MODELS.has(model) && TOP_LEVEL_READS.has(operation)) next = { ...next, where: liveWhere(next.where) };
                if (isObject(next.include) || isObject(next.select)) next = scopeNested(model, next);
                return query(next as never);
            },
        },
    },
});
