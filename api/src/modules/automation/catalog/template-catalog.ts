import { AutomationTriggerKind, ModuleKey } from 'generated/prisma';
import { GraphEdge, GraphNode, RuleDefinition, TRIGGER_NODE_ID, WorkflowGraph } from '../engine/rule-definition.types';

export interface SystemTemplate {
    key: string;
    module: ModuleKey;
    name: string;
    description: string;
    category: string;
    definition: RuleDefinition;
}

type N = Omit<GraphNode, 'position'> & { at: [number, number] };

/** Build a template graph: nodes with grid positions ([column, row]) and edges as `source:port>target`. */
function graph(nodes: N[], edges: string[]): WorkflowGraph {
    const all: N[] = [{ id: TRIGGER_NODE_ID, type: 'trigger', inputs: {}, at: [0, 0] }, ...nodes];
    return {
        nodes: all.map(({ at, ...n }) => ({ ...n, position: { x: at[1] * 300, y: at[0] * 150 } })),
        edges: edges.map((e, i): GraphEdge => {
            const [from, target] = e.split('>');
            const cut = from.indexOf(':');
            const [source, port] = cut < 0 ? [from, undefined] : [from.slice(0, cut), from.slice(cut + 1)];
            return { id: `e${i + 1}`, source, ...(port ? { source_port: port } : {}), target };
        }),
    };
}

/** 20 §5, §14 — recipes shipped with the platform (organization_id null). Organization templates live in the DB. */
export const SYSTEM_TEMPLATES: SystemTemplate[] = [
    {
        key: 'deal-won-kickoff-task',
        module: ModuleKey.CRM,
        name: 'Deal won → kick-off task',
        description: 'When a deal is won, create a high-priority kick-off task.',
        category: 'Sales',
        definition: {
            trigger_kind: AutomationTriggerKind.EVENT,
            trigger_key: 'crm.deal.won',
            conditions: { all: [] },
            graph: graph([{ id: 'create_task', type: 'tasks.create', name: 'Kick-off task', inputs: { title: 'Kick-off: {{event.payload.name}}', priority: 'HIGH' }, at: [0, 1] }], ['trigger>create_task']),
        },
    },
    {
        key: 'urgent-ticket-alert',
        module: ModuleKey.SUPPORT,
        name: 'Urgent ticket → alert the team lead',
        description: 'Notify a lead whenever a ticket arrives with HIGH or URGENT priority.',
        category: 'Support',
        definition: {
            trigger_kind: AutomationTriggerKind.EVENT,
            trigger_key: 'support.ticket.created',
            conditions: { all: [{ path: 'event.payload.priority', operator: 'in', value: ['HIGH', 'URGENT'] }] },
            graph: graph([{ id: 'notify_lead', type: 'notifications.notify', name: 'Alert the lead', inputs: { recipient_membership_ids: [], title: 'Urgent ticket: {{event.payload.subject}}', link: '/support/tickets/{{event.entity_id}}' }, at: [0, 1] }], ['trigger>notify_lead']),
        },
    },
    {
        key: 'ticket-ai-triage',
        module: ModuleKey.SUPPORT,
        name: 'New ticket → AI triage and route',
        description: 'The AI classifies each new ticket (billing, bug, feature request, other); a Switch sends each kind to the right people. Low-confidence answers go to a person.',
        category: 'Support',
        definition: {
            trigger_kind: AutomationTriggerKind.EVENT,
            trigger_key: 'support.ticket.created',
            conditions: { all: [] },
            graph: graph(
                [
                    { id: 'classify', type: 'ai.step', name: 'Classify ticket', inputs: { operation: 'CLASSIFY', text: '{{event.payload.subject}}\n{{event.payload.description}}', labels: 'billing, bug, feature request, other', confidence_threshold: 70 }, at: [0, 1] },
                    { id: 'route', type: 'logic.switch', name: 'Route by kind', inputs: { value: '{{steps.classify.output.label}}', cases: [{ key: 'billing', label: 'Billing', value: 'billing' }, { key: 'bug', label: 'Bug', value: 'bug' }] }, at: [0, 2] },
                    { id: 'notify_finance', type: 'notifications.notify', name: 'Tell finance', inputs: { recipient_membership_ids: [], title: 'Billing ticket: {{event.payload.subject}}', link: '/support/tickets/{{event.entity_id}}' }, at: [-1, 3] },
                    { id: 'bug_task', type: 'tasks.create', name: 'Bug task', inputs: { title: 'Bug: {{event.payload.subject}}', description: '{{steps.classify.output.reason}}', priority: 'HIGH' }, at: [0, 3] },
                    { id: 'notify_support', type: 'notifications.notify', name: 'Tell support', inputs: { recipient_membership_ids: [], title: 'New ticket: {{event.payload.subject}}', body: 'Kind: {{steps.classify.output.label}}', link: '/support/tickets/{{event.entity_id}}' }, at: [1, 3] },
                ],
                ['trigger>classify', 'classify>route', 'classify:low_confidence>notify_support', 'route:case:billing>notify_finance', 'route:case:bug>bug_task', 'route:default>notify_support'],
            ),
        },
    },
    {
        key: 'proposal-follow-up',
        module: ModuleKey.PROPOSALS,
        name: 'Proposal sent → follow up if not accepted',
        description: 'Waits up to 3 days for the proposal to be accepted. If it is not, the AI drafts a follow-up and the owner gets a task with the draft.',
        category: 'Sales',
        definition: {
            trigger_kind: AutomationTriggerKind.EVENT,
            trigger_key: 'proposals.proposal.sent',
            conditions: { all: [] },
            graph: graph(
                [
                    { id: 'wait_accept', type: 'flow.wait_event', name: 'Wait for acceptance', inputs: { event_key: 'proposals.proposal.accepted', entity_id: '{{event.entity_id}}', timeout_hours: 72 }, at: [0, 1] },
                    { id: 'draft', type: 'ai.step', name: 'Draft follow-up', inputs: { operation: 'DRAFT', text: '{{event.payload}}', instructions: 'Write a short, friendly follow-up email about the proposal "{{event.payload.title}}". Offer to answer questions.' }, at: [1, 2] },
                    { id: 'task', type: 'tasks.create', name: 'Follow-up task', inputs: { title: 'Follow up: {{event.payload.title}}', description: '{{steps.draft.output.text}}', priority: 'MEDIUM' }, at: [1, 3] },
                ],
                ['trigger>wait_accept', 'wait_accept:timeout>draft', 'draft>task'],
            ),
        },
    },
    {
        key: 'overdue-invoices-digest',
        module: ModuleKey.FINANCE,
        name: 'Weekday 9:00 → overdue invoice tasks',
        description: 'Every weekday morning, list overdue invoices and create one follow-up task per invoice, then post a summary.',
        category: 'Finance',
        definition: {
            trigger_kind: AutomationTriggerKind.SCHEDULE,
            trigger_key: 'schedule.cron',
            trigger_config: { cron: '0 9 * * 1-5', timezone: 'UTC' },
            conditions: { all: [] },
            graph: graph(
                [
                    { id: 'overdue', type: 'tool.finance_invoices_read', name: 'Find overdue invoices', inputs: { status: 'OVERDUE', limit: 50 }, at: [0, 1] },
                    { id: 'each_invoice', type: 'logic.loop', name: 'For each invoice', inputs: { items: '{{steps.overdue.output.data}}', max_items: 50 }, at: [0, 2] },
                    { id: 'task', type: 'tasks.create', name: 'Follow-up task', inputs: { title: 'Chase invoice {{item.number}}', priority: 'HIGH' }, at: [1, 3] },
                    { id: 'summary', type: 'notifications.notify', name: 'Summary', inputs: { recipient_membership_ids: [], title: '{{steps.each_invoice.output.count}} overdue invoices', body: 'A follow-up task was created for each.' }, at: [0, 3] },
                ],
                ['trigger>overdue', 'overdue>each_invoice', 'each_invoice:each>task', 'each_invoice:done>summary'],
            ),
        },
    },
    {
        key: 'deal-handover-button',
        module: ModuleKey.CRM,
        name: 'Deal button → hand over to delivery',
        description: 'A "Run workflow" button on deals: asks the delivery lead to approve, then creates the kick-off task and notifies the team, or tells the owner it was rejected.',
        category: 'Sales',
        definition: {
            trigger_kind: AutomationTriggerKind.MANUAL,
            trigger_key: 'manual',
            trigger_config: { entity_type: 'CRM_DEAL' },
            conditions: { all: [] },
            graph: graph(
                [
                    { id: 'approve', type: 'flow.approval', name: 'Delivery lead approves', inputs: { approver_membership_id: '', message: 'Hand over deal {{event.entity_id}} to delivery?', expires_after_hours: 48 }, at: [0, 1] },
                    { id: 'kickoff', type: 'tasks.create', name: 'Kick-off task', inputs: { title: 'Kick-off for deal {{event.entity_id}}', priority: 'HIGH' }, at: [0, 2] },
                    { id: 'tell_owner', type: 'notifications.notify', name: 'Tell the owner', inputs: { recipient_membership_ids: [], title: 'Hand-over rejected', body: '{{steps.approve.output.comment}}' }, at: [1, 2] },
                ],
                ['trigger>approve', 'approve:approved>kickoff', 'approve:rejected>tell_owner'],
            ),
        },
    },
    {
        key: 'form-submission-webhook',
        module: ModuleKey.BUSINESS_DOCS,
        name: 'Form submitted → send to webhook',
        description: 'Forward every Docs form submission to an outbound webhook.',
        category: 'Integrations',
        definition: {
            trigger_kind: AutomationTriggerKind.EVENT,
            trigger_key: 'docs.form.submitted',
            conditions: { all: [] },
            graph: graph([{ id: 'forward', type: 'webhook.call', name: 'Forward', inputs: { webhook_id: '' }, at: [0, 1] }], ['trigger>forward']),
        },
    },
    {
        key: 'file-uploaded-approval',
        module: ModuleKey.DOCUMENTS,
        name: 'Contract file uploaded → approval, then notify',
        description: 'When a document is uploaded, ask an approver; once approved, tell the team.',
        category: 'Documents',
        definition: {
            trigger_kind: AutomationTriggerKind.EVENT,
            trigger_key: 'documents.document.uploaded',
            conditions: { all: [] },
            graph: graph(
                [
                    { id: 'review', type: 'flow.approval', name: 'Review', inputs: { approver_membership_id: '', message: 'Review {{event.payload.title}}', expires_after_hours: 48 }, at: [0, 1] },
                    { id: 'tell_team', type: 'notifications.notify', name: 'Tell the team', inputs: { recipient_membership_ids: [], title: 'Approved file: {{event.payload.title}}' }, at: [0, 2] },
                ],
                ['trigger>review', 'review:approved>tell_team'],
            ),
        },
    },
    {
        key: 'weekday-morning-digest',
        module: ModuleKey.AUTOMATION,
        name: 'Weekday 9:00 → webhook digest',
        description: 'Every weekday at 9:00 call a webhook (for example a reporting system).',
        category: 'Scheduled',
        definition: {
            trigger_kind: AutomationTriggerKind.SCHEDULE,
            trigger_key: 'schedule.cron',
            trigger_config: { cron: '0 9 * * 1-5', timezone: 'UTC' },
            conditions: { all: [] },
            graph: graph([{ id: 'digest', type: 'webhook.call', name: 'Digest', inputs: { webhook_id: '' }, at: [0, 1] }], ['trigger>digest']),
        },
    },
];
