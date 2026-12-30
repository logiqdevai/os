import { AutomationActionKind, ModuleKey } from 'generated/prisma';

/** One input of a block, rendered by the canvas builder's side panel. Values may contain `{{…}}` templates. */
export interface BlockField {
    key: string;
    label: string;
    type:
        | 'text' | 'textarea' | 'number' | 'boolean' | 'json' | 'select'
        | 'member' | 'members' | 'webhook' | 'conditions' | 'approval_policy'
        /** Record picker backed by GET /automation/lookup?kind=<record>. */
        | 'record'
        /** Event key picker (trigger catalog). */
        | 'event'
        /** Another workflow of the organization. */
        | 'workflow'
        /** Several MCP tools (AI agent). */
        | 'tools'
        /** Switch cases: [{ key, label, value }]. */
        | 'cases'
        /** Key → template rows: [{ key, value }]. */
        | 'fields_map'
        /** AI extract fields: [{ key, description }]. */
        | 'extract_fields';
    required?: boolean;
    placeholder?: string;
    help?: string;
    options?: { id: string; label: string }[];
    default?: unknown;
    /** For `record`: which lookup (company, contact, deal, project, task, ticket, channel, space, member …). */
    record?: string;
    /** Show only when another input has one of these values. */
    show_when?: { key: string; values: unknown[] };
}

export type BlockExecutor =
    /** Executed by the engine itself (logic, flow, AI, notify, webhook). */
    | { type: 'builtin' }
    /** Executed through a module's MCP tool (same service, zod validation and permission as REST). */
    | { type: 'mcp'; tool: string; map?: (inputs: Record<string, unknown>) => Record<string, unknown> };

export type BlockCategory = 'logic' | 'flow' | 'data' | 'ai' | 'people' | 'communication' | 'module';

export interface BlockDefinition {
    key: string;
    module: ModuleKey;
    category: BlockCategory;
    name: string;
    description: string;
    kind: AutomationActionKind;
    executor: BlockExecutor;
    /** Output ports. A function derives them from the inputs (Switch cases). */
    ports: string[] | ((inputs: Record<string, unknown>) => string[]);
    required_permission?: string;
    /** 20 §6 — delete, payment, external send: needs explicit enablement and (by default) approval. */
    is_destructive?: boolean;
    is_customer_facing?: boolean;
    retryable?: boolean;
    fields: BlockField[];
    /** Builder hint: what the output looks like (for the variable picker before a test run). */
    output_example?: Record<string, unknown>;
}

const PRIORITIES = [
    { id: 'LOW', label: 'Low' },
    { id: 'MEDIUM', label: 'Medium' },
    { id: 'HIGH', label: 'High' },
    { id: 'URGENT', label: 'Urgent' },
];

const OUT = ['out'];
const updateMap = (inputs: Record<string, unknown>) => ({ id: inputs.id, ...((inputs.changes as Record<string, unknown>) ?? {}) });
const recordId = (label: string, record: string): BlockField => ({ key: 'id', label, type: 'record', record, required: true, default: '{{event.entity_id}}', help: 'Defaults to the record of the triggering event.' });
const changes: BlockField = { key: 'changes', label: 'Fields to set (JSON)', type: 'json', required: true, placeholder: '{ "status": "IN_PROGRESS" }' };

/** Ports of a Switch: one per case plus `default`. */
export const switchPorts = (inputs: Record<string, unknown>) => [
    ...(Array.isArray(inputs.cases) ? (inputs.cases as { key?: string }[]).map((c) => `case:${c.key}`).filter((p) => p !== 'case:undefined') : []),
    'default',
];

/**
 * 20 §4 — built-in and curated blocks. Every MCP tool of the platform is also a block (`tool.<name>`, built from the
 * MCP registry by BlockRegistryService); the curated module blocks below are friendlier versions of common tools.
 */
export const BLOCK_CATALOG: BlockDefinition[] = [
    // --- Logic -----------------------------------------------------------------------------------
    {
        key: 'logic.if', module: ModuleKey.AUTOMATION, category: 'logic', name: 'If / Else', kind: AutomationActionKind.BRANCH, executor: { type: 'builtin' },
        description: 'Checks conditions and continues on the "true" or the "false" path.', ports: ['true', 'false'],
        fields: [{ key: 'conditions', label: 'Conditions', type: 'conditions', required: true }],
        output_example: { passed: true },
    },
    {
        key: 'logic.switch', module: ModuleKey.AUTOMATION, category: 'logic', name: 'Switch', kind: AutomationActionKind.BRANCH, executor: { type: 'builtin' },
        description: 'Compares one value with several cases and continues on the matching path (or "default").', ports: switchPorts,
        fields: [
            { key: 'value', label: 'Value', type: 'text', required: true, placeholder: '{{steps.classify.output.label}}' },
            { key: 'cases', label: 'Cases', type: 'cases', required: true, default: [{ key: 'a', label: 'A', value: '' }, { key: 'b', label: 'B', value: '' }] },
        ],
        output_example: { value: 'billing', matched: 'case:billing' },
    },
    {
        key: 'logic.loop', module: ModuleKey.AUTOMATION, category: 'logic', name: 'For each', kind: AutomationActionKind.LOOP, executor: { type: 'builtin' },
        description: 'Runs the blocks on the "each" path once per item of a list ({{item}}, {{index}}), then continues on "done".', ports: ['each', 'done'],
        fields: [
            { key: 'items', label: 'List', type: 'text', required: true, placeholder: '{{steps.find_invoices.output.data}}' },
            { key: 'max_items', label: 'Maximum items', type: 'number', default: 100, help: 'Items beyond this are left out (hard limit 1000).' },
        ],
        output_example: { count: 2, results: [] },
    },
    {
        key: 'logic.merge', module: ModuleKey.AUTOMATION, category: 'logic', name: 'Merge', kind: AutomationActionKind.MERGE, executor: { type: 'builtin' },
        description: 'Waits until every path leading here has finished, then continues once with all their outputs.', ports: OUT, fields: [],
        output_example: { inputs: {} },
    },
    {
        key: 'logic.filter', module: ModuleKey.AUTOMATION, category: 'data', name: 'Filter list', kind: AutomationActionKind.TRANSFORM, executor: { type: 'builtin' },
        description: 'Keeps the items of a list that match the conditions (use item.<field> as the path).', ports: OUT,
        fields: [
            { key: 'items', label: 'List', type: 'text', required: true, placeholder: '{{steps.list_tasks.output.data}}' },
            { key: 'conditions', label: 'Keep items where', type: 'conditions', required: true },
        ],
        output_example: { items: [], count: 0 },
    },
    {
        key: 'logic.aggregate', module: ModuleKey.AUTOMATION, category: 'data', name: 'Summarize list', kind: AutomationActionKind.TRANSFORM, executor: { type: 'builtin' },
        description: 'Count, sum, average, minimum, maximum, unique values or counts per group of a list.', ports: OUT,
        fields: [
            { key: 'items', label: 'List', type: 'text', required: true, placeholder: '{{steps.list_invoices.output.data}}' },
            {
                key: 'operation', label: 'Operation', type: 'select', required: true, default: 'count',
                options: [
                    { id: 'count', label: 'Count' }, { id: 'sum', label: 'Sum' }, { id: 'avg', label: 'Average' }, { id: 'min', label: 'Minimum' },
                    { id: 'max', label: 'Maximum' }, { id: 'unique', label: 'Unique values' }, { id: 'group_count', label: 'Count per group' },
                ],
            },
            { key: 'field', label: 'Field', type: 'text', placeholder: 'total_amount', help: 'Field of each item (not needed for Count).' },
        ],
        output_example: { result: 0, count: 0 },
    },
    {
        key: 'data.set', module: ModuleKey.AUTOMATION, category: 'data', name: 'Set values', kind: AutomationActionKind.TRANSFORM, executor: { type: 'builtin' },
        description: 'Builds named values from templates and filters, e.g. {{event.payload.name | upper}} or {{now | add_days:3 | date}}.', ports: OUT,
        fields: [{ key: 'fields', label: 'Values', type: 'fields_map', required: true, default: [{ key: 'value', value: '' }] }],
        output_example: {},
    },
    {
        key: 'logic.stop', module: ModuleKey.AUTOMATION, category: 'logic', name: 'Stop', kind: AutomationActionKind.STOP, executor: { type: 'builtin' },
        description: 'Ends the run here, as succeeded or failed.', ports: [],
        fields: [
            { key: 'status', label: 'End as', type: 'select', required: true, default: 'succeeded', options: [{ id: 'succeeded', label: 'Succeeded' }, { id: 'failed', label: 'Failed' }] },
            { key: 'message', label: 'Message', type: 'text' },
        ],
    },

    // --- Flow ------------------------------------------------------------------------------------
    {
        key: 'flow.wait', module: ModuleKey.AUTOMATION, category: 'flow', name: 'Wait', kind: AutomationActionKind.WAIT, executor: { type: 'builtin' },
        description: 'Pauses for a duration or until a date, then continues.', ports: OUT,
        fields: [
            { key: 'mode', label: 'Wait', type: 'select', required: true, default: 'duration', options: [{ id: 'duration', label: 'For a duration' }, { id: 'until_date', label: 'Until a date' }] },
            { key: 'amount', label: 'Amount', type: 'number', default: 1, show_when: { key: 'mode', values: ['duration'] } },
            { key: 'unit', label: 'Unit', type: 'select', default: 'hours', options: [{ id: 'minutes', label: 'Minutes' }, { id: 'hours', label: 'Hours' }, { id: 'days', label: 'Days' }], show_when: { key: 'mode', values: ['duration'] } },
            { key: 'until', label: 'Date', type: 'text', placeholder: '{{event.payload.due_date | add_days:-1}}', show_when: { key: 'mode', values: ['until_date'] } },
        ],
        output_example: { resumed_at: '' },
    },
    {
        key: 'flow.wait_event', module: ModuleKey.AUTOMATION, category: 'flow', name: 'Wait for event', kind: AutomationActionKind.WAIT_FOR_EVENT, executor: { type: 'builtin' },
        description: 'Pauses until something happens, e.g. the customer replies or the task is completed. "timeout" continues when it does not happen in time.', ports: ['out', 'timeout'],
        fields: [
            { key: 'event_key', label: 'Event', type: 'event', required: true },
            { key: 'entity_id', label: 'Only for record', type: 'text', default: '{{event.entity_id}}', help: 'Leave empty for any record.' },
            { key: 'conditions', label: 'And the event matches', type: 'conditions' },
            { key: 'timeout_hours', label: 'Give up after (hours)', type: 'number', default: 72 },
        ],
        output_example: { event: { event_key: '', entity_id: '', payload: {} }, timed_out: false },
    },
    {
        key: 'flow.approval', module: ModuleKey.AUTOMATION, category: 'flow', name: 'Approval', kind: AutomationActionKind.APPROVAL, executor: { type: 'builtin' },
        description: 'Pauses until an approver decides: one member, or a reusable approval policy. Continues on "approved" or "rejected".', ports: ['approved', 'rejected'],
        fields: [
            { key: 'policy_id', label: 'Approval policy', type: 'approval_policy', help: 'Use a reusable policy, or pick one approver below.' },
            { key: 'approver_membership_id', label: 'Approver', type: 'member' },
            { key: 'message', label: 'Message to the approver', type: 'textarea', required: true, default: 'Please review {{event.payload.name}}' },
            { key: 'expires_after_hours', label: 'Expires after (hours)', type: 'number', default: 48, help: 'An expired request takes the "rejected" path.' },
        ],
        output_example: { decision: 'APPROVED', approved_by: '', comment: '' },
    },
    {
        key: 'flow.run_workflow', module: ModuleKey.AUTOMATION, category: 'flow', name: 'Run workflow', kind: AutomationActionKind.SUB_WORKFLOW, executor: { type: 'builtin' },
        description: 'Starts another published workflow (a reusable sub-flow) with a payload, and can wait for it to finish.', ports: OUT,
        required_permission: 'automation.rules.run',
        fields: [
            { key: 'rule_id', label: 'Workflow', type: 'workflow', required: true },
            { key: 'payload', label: 'Payload (JSON)', type: 'json', help: 'Exposed to that workflow as {{event.payload.*}}.', default: { record_id: '{{event.entity_id}}' } },
            { key: 'entity_id', label: 'Record id', type: 'text', default: '{{event.entity_id}}' },
            { key: 'wait', label: 'Wait until it finishes', type: 'boolean', default: true },
        ],
        output_example: { run_id: '', status: 'SUCCEEDED', output: {} },
    },

    // --- People ----------------------------------------------------------------------------------
    {
        key: 'human.task', module: ModuleKey.TASKS, category: 'people', name: 'Create task and wait', kind: AutomationActionKind.WAIT_FOR_EVENT, executor: { type: 'builtin' },
        description: 'Creates a task for a person and pauses until it is completed ("timeout" when it is not done in time).', ports: ['out', 'timeout'],
        required_permission: 'tasks.tasks.create',
        fields: [
            { key: 'title', label: 'Title', type: 'text', required: true, placeholder: 'Review {{event.payload.name}}' },
            { key: 'description', label: 'Description', type: 'textarea' },
            { key: 'assignee_ids', label: 'Assignees', type: 'members', required: true },
            { key: 'project_id', label: 'Project', type: 'record', record: 'project' },
            { key: 'due_in_days', label: 'Due in (days)', type: 'number', default: 2 },
            { key: 'timeout_hours', label: 'Give up after (hours)', type: 'number', default: 168 },
        ],
        output_example: { task_id: '', completed_at: '', timed_out: false },
    },

    // --- AI --------------------------------------------------------------------------------------
    {
        key: 'ai.step', module: ModuleKey.AUTOMATION, category: 'ai', name: 'AI step', kind: AutomationActionKind.AI_STEP, executor: { type: 'builtin' },
        description: "Summarize, classify, extract fields or draft text with the organization's own AI key. The output is only used by later blocks and is never sent by itself.",
        ports: ['out', 'low_confidence'], retryable: true,
        fields: [
            { key: 'operation', label: 'Operation', type: 'select', required: true, default: 'SUMMARIZE', options: [{ id: 'SUMMARIZE', label: 'Summarize' }, { id: 'CLASSIFY', label: 'Classify' }, { id: 'EXTRACT', label: 'Extract fields' }, { id: 'DRAFT', label: 'Draft text' }] },
            { key: 'text', label: 'Input text', type: 'textarea', required: true, default: '{{event.payload}}', help: 'What the AI reads. Use templates such as {{event.payload.description}}.' },
            { key: 'instructions', label: 'Instructions', type: 'textarea', placeholder: 'Write a friendly reminder to the customer about the due invoice.' },
            { key: 'labels', label: 'Labels', type: 'text', placeholder: 'billing, bug, feature request, other', help: 'Comma-separated. Classify picks exactly one.', show_when: { key: 'operation', values: ['CLASSIFY'] } },
            { key: 'extract_fields', label: 'Fields to extract', type: 'extract_fields', default: [{ key: 'name', description: 'Full name of the person' }], show_when: { key: 'operation', values: ['EXTRACT'] } },
            { key: 'confidence_threshold', label: 'Minimum confidence %', type: 'number', help: 'Below it the "low_confidence" path is taken. Empty = organization default.', show_when: { key: 'operation', values: ['CLASSIFY', 'EXTRACT'] } },
        ],
        output_example: { text: '', label: '', confidence: 0, fields: {} },
    },
    {
        key: 'ai.agent', module: ModuleKey.AUTOMATION, category: 'ai', name: 'AI agent', kind: AutomationActionKind.AI_STEP, executor: { type: 'builtin' },
        description: 'Give the AI a goal and the tools it may use; it decides which to call (as the run-as principal, with its permissions) and reports back.',
        ports: OUT, retryable: true,
        fields: [
            { key: 'goal', label: 'Goal', type: 'textarea', required: true, placeholder: 'Find the company of {{event.payload.email}} and add a note with a summary of the request.' },
            { key: 'context', label: 'Context', type: 'textarea', default: '{{event.payload}}' },
            { key: 'tools', label: 'Allowed tools', type: 'tools', required: true, help: 'Only these tools can be called. Sensitive tools also need destructive actions allowed on the workflow.' },
            { key: 'max_steps', label: 'Maximum tool calls', type: 'number', default: 8, help: 'Hard limit 20.' },
        ],
        output_example: { answer: '', tool_calls: [] },
    },

    // --- Communication ---------------------------------------------------------------------------
    {
        key: 'notifications.notify', module: ModuleKey.NOTIFICATIONS, category: 'communication', name: 'Send notification', kind: AutomationActionKind.NOTIFY, executor: { type: 'builtin' },
        description: 'In-app notification (and the recipients\' channels) through 14 Notifications.', ports: OUT,
        fields: [
            { key: 'recipient_membership_ids', label: 'Recipients', type: 'members', required: true },
            { key: 'title', label: 'Title', type: 'text', required: true, placeholder: 'New lead: {{event.payload.name}}' },
            { key: 'body', label: 'Message', type: 'textarea' },
            { key: 'link', label: 'Link', type: 'text', placeholder: '/crm/leads/{{event.entity_id}}' },
        ],
        output_example: { recipients: 1 },
    },
    {
        key: 'comm.send', module: ModuleKey.COMMUNICATION, category: 'communication', name: 'Send email or SMS', kind: AutomationActionKind.SEND_COMMUNICATION,
        executor: { type: 'mcp', tool: 'communications_messages_send', map: (i) => ({ ...i, send: true }) },
        required_permission: 'communications.messages.send', is_customer_facing: true,
        description: 'Sends an email or SMS to a contact or address through 11 Communications (optionally from a template). Customer-facing: needs destructive actions allowed and, by default, the owner\'s approval.',
        ports: OUT,
        fields: [
            { key: 'channel', label: 'Channel', type: 'select', required: true, default: 'EMAIL', options: [{ id: 'EMAIL', label: 'Email' }, { id: 'SMS', label: 'SMS' }] },
            { key: 'contact_id', label: 'Contact', type: 'record', record: 'contact', help: 'Or an address below.' },
            { key: 'to_address', label: 'To address', type: 'text', placeholder: '{{event.payload.email}}' },
            { key: 'template_id', label: 'Template id', type: 'text' },
            { key: 'subject', label: 'Subject', type: 'text', show_when: { key: 'channel', values: ['EMAIL'] } },
            { key: 'body_text', label: 'Message', type: 'textarea', placeholder: '{{steps.draft.output.text}}' },
            { key: 'company_id', label: 'Company', type: 'record', record: 'company' },
        ],
        output_example: { id: '', status: 'QUEUED' },
    },
    {
        key: 'messaging.message.post', module: ModuleKey.MESSAGING, category: 'communication', name: 'Post to channel', kind: AutomationActionKind.POST_MESSAGE,
        executor: { type: 'mcp', tool: 'messaging_messages_post' }, required_permission: 'messaging.messages.post',
        description: 'Posts a message in a team channel (12 Messaging).', ports: OUT,
        fields: [
            { key: 'channel_id', label: 'Channel', type: 'record', record: 'channel', required: true },
            { key: 'body', label: 'Message', type: 'textarea', required: true },
        ],
        output_example: { id: '' },
    },
    {
        key: 'webhook.call', module: ModuleKey.AUTOMATION, category: 'communication', name: 'Call webhook', kind: AutomationActionKind.CALL_WEBHOOK, executor: { type: 'builtin' },
        description: 'POSTs a signed JSON payload to one of the organization\'s outbound webhook endpoints.', ports: OUT,
        required_permission: 'automation.webhooks.read',
        fields: [
            { key: 'webhook_id', label: 'Endpoint', type: 'webhook', required: true },
            { key: 'payload', label: 'Payload (JSON, optional)', type: 'json', help: 'Defaults to the triggering event.' },
        ],
        output_example: { delivery_id: '', status_code: 200 },
    },

    // --- Curated module blocks (through MCP tools) -----------------------------------------------
    {
        key: 'tasks.create', module: ModuleKey.TASKS, category: 'module', name: 'Create task', kind: AutomationActionKind.CREATE_RECORD,
        executor: { type: 'mcp', tool: 'tasks_tasks_create' }, required_permission: 'tasks.tasks.create',
        description: 'Creates a task (06 Tasks).', ports: OUT,
        fields: [
            { key: 'title', label: 'Title', type: 'text', required: true, placeholder: 'Kick-off with {{event.payload.name}}' },
            { key: 'description', label: 'Description', type: 'textarea' },
            { key: 'project_id', label: 'Project', type: 'record', record: 'project' },
            { key: 'assignee_ids', label: 'Assignees', type: 'members' },
            { key: 'priority', label: 'Priority', type: 'select', options: PRIORITIES },
        ],
        output_example: { id: '', title: '' },
    },
    {
        key: 'tasks.update', module: ModuleKey.TASKS, category: 'module', name: 'Update task', kind: AutomationActionKind.UPDATE_FIELD,
        executor: { type: 'mcp', tool: 'tasks_tasks_update', map: updateMap }, required_permission: 'tasks.tasks.update',
        description: 'Updates fields of a task (status, assignee, priority …).', ports: OUT, fields: [recordId('Task', 'task'), changes],
    },
    {
        key: 'tasks.assign', module: ModuleKey.TASKS, category: 'module', name: 'Assign task', kind: AutomationActionKind.ASSIGN,
        executor: { type: 'mcp', tool: 'tasks_tasks_assign' }, required_permission: 'tasks.tasks.assign',
        description: 'Sets the assignees of a task.', ports: OUT,
        fields: [recordId('Task', 'task'), { key: 'assignee_ids', label: 'Assignees', type: 'members', required: true }],
    },
    {
        key: 'crm.lead.create', module: ModuleKey.CRM, category: 'module', name: 'Create lead', kind: AutomationActionKind.CREATE_RECORD,
        executor: { type: 'mcp', tool: 'crm_leads_create' }, required_permission: 'crm.leads.create',
        description: 'Creates a CRM lead (for example from an inbound webhook or a form).', ports: OUT,
        fields: [
            { key: 'name', label: 'Name', type: 'text', required: true, placeholder: '{{event.payload.body.name}}' },
            { key: 'email', label: 'Email', type: 'text', placeholder: '{{event.payload.body.email}}' },
            { key: 'company_name', label: 'Company', type: 'text' },
        ],
        output_example: { id: '', name: '' },
    },
    {
        key: 'support.ticket.create', module: ModuleKey.SUPPORT, category: 'module', name: 'Create ticket', kind: AutomationActionKind.CREATE_RECORD,
        executor: { type: 'mcp', tool: 'support_tickets_create' }, required_permission: 'support.tickets.create',
        description: 'Opens a support ticket (13 Support).', ports: OUT,
        fields: [
            { key: 'subject', label: 'Subject', type: 'text', required: true },
            { key: 'description', label: 'Description', type: 'textarea' },
            { key: 'company_id', label: 'Company', type: 'record', record: 'company' },
            { key: 'priority', label: 'Priority', type: 'select', options: PRIORITIES },
        ],
        output_example: { id: '', number: '' },
    },
    {
        key: 'crm.company.update', module: ModuleKey.CRM, category: 'module', name: 'Update company', kind: AutomationActionKind.UPDATE_FIELD,
        executor: { type: 'mcp', tool: 'crm_companies_update', map: updateMap }, required_permission: 'crm.companies.update',
        description: 'Updates fields of a CRM company.', ports: OUT, fields: [recordId('Company', 'company'), changes],
    },
    {
        key: 'crm.company.assign', module: ModuleKey.CRM, category: 'module', name: 'Assign company owner', kind: AutomationActionKind.ASSIGN,
        executor: { type: 'mcp', tool: 'crm_companies_assign' }, required_permission: 'crm.companies.assign',
        description: 'Changes the owner of a CRM company.', ports: OUT,
        fields: [recordId('Company', 'company'), { key: 'owner_membership_id', label: 'New owner', type: 'member', required: true }],
    },
    {
        key: 'crm.deal.update', module: ModuleKey.CRM, category: 'module', name: 'Update deal', kind: AutomationActionKind.UPDATE_FIELD,
        executor: { type: 'mcp', tool: 'crm_deals_update', map: updateMap }, required_permission: 'crm.deals.update',
        description: 'Updates fields of a deal.', ports: OUT, fields: [recordId('Deal', 'deal'), changes],
    },
    {
        key: 'projects.project.update', module: ModuleKey.PROJECTS, category: 'module', name: 'Update project', kind: AutomationActionKind.UPDATE_FIELD,
        executor: { type: 'mcp', tool: 'projects_projects_update', map: updateMap }, required_permission: 'projects.projects.update',
        description: 'Updates fields of a project.', ports: OUT, fields: [recordId('Project', 'project'), changes],
    },
    {
        key: 'docs.page.create', module: ModuleKey.BUSINESS_DOCS, category: 'module', name: 'Create doc page', kind: AutomationActionKind.CREATE_RECORD,
        executor: { type: 'mcp', tool: 'docs_pages_create' }, required_permission: 'docs.pages.create',
        description: 'Creates a wiki page in a space (15 Docs).', ports: OUT,
        fields: [
            { key: 'space_id', label: 'Space', type: 'record', record: 'space', required: true },
            { key: 'title', label: 'Title', type: 'text', required: true },
            { key: 'content', label: 'Content (markdown)', type: 'textarea' },
        ],
        output_example: { id: '', title: '' },
    },
];

export const BLOCK_BY_KEY = new Map(BLOCK_CATALOG.map((b) => [b.key, b]));

/** What the value of each field type looks like in `node.inputs` (for agents and API callers building a graph as JSON). */
export const FIELD_VALUE_SHAPES: Record<BlockField['type'], string> = {
    text: 'string (templates allowed)',
    textarea: 'string (templates allowed)',
    number: 'number',
    boolean: 'true or false',
    json: 'object (string values may be templates)',
    select: 'one of the option ids',
    member: 'membership id (UUID), or a template such as {{event.payload.owner_membership_id}}',
    members: 'array of membership ids (UUIDs) or templates, e.g. ["{{event.payload.owner_membership_id}}"]',
    webhook: 'id of an outbound webhook endpoint (automation_webhooks_list)',
    conditions: '{ all: [{ path, operator, value }] } or { any: [...] }; path such as event.payload.amount; operators: eq, neq, gt, gte, lt, lte, contains, not_contains, starts_with, ends_with, in, not_in, exists, not_exists, changed',
    approval_policy: 'id of an approval policy (automation_approval_policies_list)',
    record: 'id of a record of the field\'s record kind, or a template such as {{event.entity_id}}',
    event: 'event key from the trigger catalog, e.g. tasks.task.completed',
    workflow: 'id (UUID) of another workflow of the organization (automation_rules_list); it must be published to run',
    tools: 'array of MCP tool names',
    cases: 'array of { key, label, value }: key is the port name (case:<key>), value is what the switch value must equal',
    fields_map: 'array of { key, value }: value is a template; read later as {{steps.<node id>.output.<key>}}',
    extract_fields: 'array of { key, description }',
};

/** Short description of a field's value for error messages: `"assignee_ids" (Assignees: array of membership ids …)`. */
export function describeField(field: Pick<BlockField, 'key' | 'label' | 'type' | 'options'>) {
    const shape = field.type === 'select' && field.options?.length ? `one of ${field.options.map((o) => o.id).join(', ')}` : FIELD_VALUE_SHAPES[field.type];
    return `"${field.key}" (${field.label}: ${shape})`;
}

/** Prefix of blocks generated from MCP tools: `tool.crm_companies_list`. */
export const TOOL_BLOCK_PREFIX = 'tool.';

export function portsOf(def: Pick<BlockDefinition, 'ports'>, inputs: Record<string, unknown>): string[] {
    return typeof def.ports === 'function' ? def.ports(inputs ?? {}) : def.ports;
}
