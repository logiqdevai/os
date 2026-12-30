import { Injectable, Logger } from '@nestjs/common';
import { McpRegistry } from '@/core/mcp/mcp.registry';
import { OrgContext } from '@/shared/authorization/interfaces/org-context.interface';
import { HelpService } from '@/modules/help/help.service';

/**
 * Record routes the assistant can resolve to a name (21). `tool` is the MCP read tool of the record and `arg` its id
 * argument (default `id`). Routes the app map lists but this table leaves out still resolve to their kind and id.
 */
const RECORD_ROUTES: Record<string, { kind: string; tool?: string; arg?: string }> = {
    '/admin/access-reviews/:id': { kind: 'access review', tool: 'organizations_access_reviews_get' },
    '/admin/branches/:id': { kind: 'branch', tool: 'organizations_branches_get' },
    '/admin/members/:id': { kind: 'member', tool: 'users_members_get' },
    '/admin/roles/:id': { kind: 'role', tool: 'users_roles_get' },
    '/admin/teams/:id': { kind: 'team', tool: 'organizations_teams_get' },
    '/admin/webhooks/:id': { kind: 'webhook', tool: 'automation_webhooks_get' },
    '/automation/runs/:id': { kind: 'automation run', tool: 'automation_runs_get' },
    '/automation/workflows/:id': { kind: 'automation workflow', tool: 'automation_rules_get' },
    '/billing/invoices/:id': { kind: 'invoice', tool: 'finance_invoices_get' },
    '/boards/:id': { kind: 'board', tool: 'boards_boards_get', arg: 'board_id' },
    '/boards/spaces/:id': { kind: 'board space', tool: 'boards_spaces_get', arg: 'space_id' },
    '/calendar/events/:id': { kind: 'calendar event', tool: 'calendar_events_get' },
    '/campaigns/:id': { kind: 'campaign', tool: 'communications_campaigns_get' },
    '/campaigns/templates/:id': { kind: 'email / SMS template', tool: 'communications_templates_get' },
    '/campaigns/threads/:id': { kind: 'email / SMS conversation thread', tool: 'communications_threads_get' },
    '/campaigns/messages/:id': { kind: 'sent email / SMS', tool: 'communications_messages_get' },
    '/contracts/:id': { kind: 'contract', tool: 'contracts_contracts_get' },
    '/crm/companies/:companyId': { kind: 'company', tool: 'crm_companies_get' },
    '/crm/contacts/:contactId': { kind: 'contact', tool: 'crm_contacts_get' },
    '/crm/deals/:dealId': { kind: 'deal', tool: 'crm_deals_get' },
    '/crm/imports/:importId': { kind: 'CRM import', tool: 'crm_records_import_get' },
    '/crm/leads/:leadId': { kind: 'lead', tool: 'crm_leads_get' },
    '/docs/pages/:id': { kind: 'Docs page', tool: 'docs_pages_get' },
    '/docs/polls/:id': { kind: 'poll', tool: 'docs_polls_get' },
    '/expenses/claims/:id': { kind: 'expense claim', tool: 'finance_expense_claims_get' },
    '/expenses/records/:id': { kind: 'expense', tool: 'finance_records_get' },
    '/files/documents/:id': { kind: 'file', tool: 'documents_documents_get' },
    '/messages/c/:channelId': { kind: 'team messages conversation (channel or DM)', tool: 'messaging_channels_get' },
    '/people/employees/:employeeId': { kind: 'employee', tool: 'employees_employees_get' },
    '/projects/:projectId': { kind: 'project', tool: 'projects_projects_get' },
    '/proposals/:id': { kind: 'proposal', tool: 'proposals_proposals_get' },
    '/support/c/:conversationId': { kind: 'support conversation', tool: 'support_conversations_get' },
    '/support/incidents/:id': { kind: 'support incident', tool: 'support_incidents_get' },
    '/support/knowledge/:articleId': { kind: 'knowledge base article', tool: 'support_knowledge_get' },
    '/support/tickets/:reference': { kind: 'support ticket', tool: 'support_tickets_get', arg: 'id_or_reference' },
    '/tasks/:identifier': { kind: 'task', tool: 'tasks_tasks_get' },
};

/** Fields copied from the record into the context line, in this order (names first, then what changes what the model may do). */
const SUMMARY_FIELDS = [
    'label', 'name', 'display_name', 'title', 'question', 'subject', 'identifier', 'number', 'reference', 'code',
    'kind', 'type', 'status', 'stage', 'visibility', 'is_encrypted', 'archived_at',
];
const NAME_FIELDS = ['label', 'name', 'display_name', 'title', 'question', 'subject'];
const MAX_VALUE_CHARS = 80;
const LOOKUP_TIMEOUT_MS = 2500;

interface CompiledRoute {
    pattern: string;
    regex: RegExp;
    params: string[];
    literals: number;
}

/**
 * The record behind the page the member is on (21), so short prompts work: "create a poll about lunch" on
 * /messages/c/<id> means "in this channel". The route comes from the app map (screens this member can open); the name
 * comes from the record's MCP read tool, run with the member's own permissions and access scope (a record they cannot
 * read gives only its kind and id). It is context for the model, not a tool call: no ApiCall row and no tool card.
 */
@Injectable()
export class AssistantPageContextService {
    private readonly logger = new Logger(AssistantPageContextService.name);
    private compiled = new Map<string, CompiledRoute>();

    constructor(
        private readonly registry: McpRegistry,
        private readonly help: HelpService,
    ) { }

    /** "lead "Acme website" (id 9f…; status NEW)", or null when the path is not a record screen. */
    async describe(ctx: OrgContext, rawPath: string | null | undefined): Promise<string | null> {
        if (!rawPath) return null;
        const path = rawPath.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
        const match = this.match(ctx, path);
        if (!match) return null;
        const { route, values } = match;
        const id = values[values.length - 1];
        const entry = RECORD_ROUTES[route.pattern];
        const kind = entry?.kind ?? kindFromRoute(route.pattern);
        const mode = route.pattern.endsWith('/edit') ? ' (edit form)' : route.pattern.endsWith('/fill') ? ' (filling it in)' : '';
        const summary = entry?.tool ? await this.lookup(ctx, entry.tool, entry.arg ?? 'id', id) : null;
        const fields = [`id ${id}`, ...(summary?.fields ?? [])].join('; ');
        return `${kind}${summary?.name ? ` "${summary.name}"` : ''}${mode} (${fields})`;
    }

    /** Most specific detail route of the member's app map that the path starts with. */
    private match(ctx: OrgContext, path: string) {
        let best: { route: CompiledRoute; values: string[] } | null = null;
        for (const pattern of this.help.appMapFor(ctx).detail_routes) {
            if (!pattern.includes(':')) continue;
            const route = this.compile(pattern);
            const m = route.regex.exec(path);
            if (!m) continue;
            if (!best || route.literals > best.route.literals || (route.literals === best.route.literals && route.params.length > best.route.params.length)) {
                best = { route, values: m.slice(1).map(decodeURIComponent) };
            }
        }
        return best;
    }

    private compile(pattern: string): CompiledRoute {
        let c = this.compiled.get(pattern);
        if (!c) {
            const segments = pattern.split('/').filter(Boolean);
            const params = segments.filter((s) => s.startsWith(':')).map((s) => s.slice(1));
            const body = segments.map((s) => (s.startsWith(':') ? '([^/]+)' : s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('/');
            // Deeper app paths (a thread or tab under the record) still belong to the record.
            c = { pattern, regex: new RegExp(`^/${body}(?:/.*)?$`), params, literals: segments.length - params.length };
            this.compiled.set(pattern, c);
        }
        return c;
    }

    /** Name and a few fields of the record, through its read tool, or null (no permission, not found, slow). */
    private async lookup(ctx: OrgContext, toolName: string, arg: string, id: string) {
        const tool = this.registry.listFor(ctx).find((t) => t.name === toolName);
        if (!tool) return null;
        const parsed = tool.input.safeParse({ [arg]: id });
        if (!parsed.success) return null;
        try {
            const result = await Promise.race([
                tool.handler(ctx, parsed.data),
                new Promise<null>((resolve) => setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS)),
            ]);
            return summarize(result);
        } catch (error) {
            this.logger.debug(`Page context ${toolName}(${id}) not resolved: ${(error as Error).message}`);
            return null;
        }
    }
}

function summarize(result: unknown): { name: string | null; fields: string[] } | null {
    if (!result || typeof result !== 'object' || Array.isArray(result)) return null;
    const record = result as Record<string, unknown>;
    const clip = (v: unknown) => {
        const s = String(v).replace(/\s+/g, ' ').replace(/"/g, "'").trim();
        return s.length > MAX_VALUE_CHARS ? `${s.slice(0, MAX_VALUE_CHARS - 1)}…` : s;
    };
    let name: string | null = null;
    const fields: string[] = [];
    for (const key of SUMMARY_FIELDS) {
        const v = record[key];
        if (v === null || v === undefined || v === '' || typeof v === 'object') continue;
        if (NAME_FIELDS.includes(key)) {
            // The first name-like field is the name; the others only when they say something else.
            if (!name) name = clip(v);
            else if (clip(v) !== name) fields.push(`${key} ${clip(v)}`);
            continue;
        }
        if (key === 'archived_at') fields.push('archived');
        else fields.push(`${key} ${clip(v)}`);
    }
    return { name, fields };
}

/** "/docs/checklists/:id" → "Docs checklist"; "/time/timesheets/:timesheetId" → "timesheet". */
function kindFromRoute(pattern: string) {
    const segments = pattern.split('/').filter(Boolean).filter((s) => s !== 'edit' && s !== 'fill');
    const param = segments.filter((s) => s.startsWith(':')).pop()!.slice(1);
    const idx = segments.lastIndexOf(`:${param}`);
    const named = param.replace(/Id$/, '');
    if (named !== 'id' && named !== param) return words(named);
    const resource = segments[idx - 1] ?? segments[0];
    const app = segments[0];
    const singular = resource.replace(/-/g, ' ').replace(/ies$/, 'y').replace(/s$/, '');
    return resource === app ? singular : `${words(app).replace(/s$/, '')} ${singular}`.trim();
}

function words(camel: string) {
    return camel.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/-/g, ' ').toLowerCase();
}
