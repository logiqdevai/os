import { ModuleKey } from 'generated/prisma';

/** One app that has a trash: its label, the key that manages its trash, and the keys that may move records into it. */
export interface TrashApp {
    module: ModuleKey;
    /** Shown in the Trash page and Admin → Data retention. */
    label: string;
    /** Prefix of the app's MCP trash tools (`<prefix>_trash_list` …). */
    mcp_prefix: string;
    /** Delete permanently, empty the trash, and set this app's trash period. Also sees every type in the app's trash. */
    manage_permission: string;
    /**
     * `*.delete` keys of the record types that go to this app's trash. Holding one lets a member see and restore
     * that type's trashed records. Every registered type's permission must be listed here.
     */
    delete_permissions: string[];
}

/** Every app with a trash (order = order in Admin → Data retention). Messages keep their own retention policies (12 §54). */
export const TRASH_APPS: TrashApp[] = [
    { module: ModuleKey.CRM, label: 'CRM', mcp_prefix: 'crm', manage_permission: 'crm.trash.manage', delete_permissions: ['crm.companies.delete', 'crm.contacts.delete', 'crm.leads.delete', 'crm.deals.delete', 'crm.activities.delete', 'crm.companies.update', 'crm.contacts.update', 'crm.leads.update', 'crm.deals.update'] },
    { module: ModuleKey.PROPOSALS, label: 'Proposals', mcp_prefix: 'proposals', manage_permission: 'proposals.trash.manage', delete_permissions: ['proposals.proposals.delete', 'proposals.templates.manage'] },
    { module: ModuleKey.CONTRACTS, label: 'Contracts', mcp_prefix: 'contracts', manage_permission: 'contracts.trash.manage', delete_permissions: ['contracts.contracts.delete', 'contracts.obligations.manage'] },
    { module: ModuleKey.PROJECTS, label: 'Projects', mcp_prefix: 'projects', manage_permission: 'projects.trash.manage', delete_permissions: ['projects.projects.delete', 'projects.projects.update', 'projects.milestones.manage', 'projects.workstreams.manage', 'projects.deliverables.manage', 'projects.risks.manage', 'projects.issues.manage', 'projects.status_updates.publish', 'projects.change_requests.manage'] },
    { module: ModuleKey.TASKS, label: 'Tasks', mcp_prefix: 'tasks', manage_permission: 'tasks.trash.manage', delete_permissions: ['tasks.tasks.delete'] },
    { module: ModuleKey.FINANCE, label: 'Billing', mcp_prefix: 'billing', manage_permission: 'finance.billing_trash.manage', delete_permissions: ['finance.invoices.delete'] },
    { module: ModuleKey.INCOME_EXPENSE, label: 'Expenses', mcp_prefix: 'expenses', manage_permission: 'finance.expenses_trash.manage', delete_permissions: ['finance.expenses.delete', 'finance.income.delete', 'finance.budgets.manage'] },
    { module: ModuleKey.EMPLOYEES, label: 'People', mcp_prefix: 'employees', manage_permission: 'employees.trash.manage', delete_permissions: ['employees.employees.delete', 'employees.personal_data.manage', 'employees.profile.update_own', 'employees.employees.update', 'employees.documents.manage', 'employees.hr_notes.manage', 'employees.performance.manage', 'employees.performance.read_own', 'employees.skills.manage'] },
    { module: ModuleKey.COMMUNICATION, label: 'Campaigns', mcp_prefix: 'communications', manage_permission: 'communications.trash.manage', delete_permissions: ['communications.campaigns.delete', 'communications.templates.delete', 'communications.segments.delete', 'communications.recipient_lists.delete'] },
    { module: ModuleKey.SUPPORT, label: 'Support', mcp_prefix: 'support', manage_permission: 'support.trash.manage', delete_permissions: ['support.tickets.delete', 'support.knowledge.delete', 'support.canned_responses.manage', 'support.conversations.reply'] },
    { module: ModuleKey.BUSINESS_DOCS, label: 'Docs', mcp_prefix: 'docs', manage_permission: 'docs.trash.manage', delete_permissions: ['docs.pages.delete', 'docs.pages.archive', 'docs.spaces.manage', 'docs.forms.delete', 'docs.polls.delete', 'docs.polls.create'] },
    { module: ModuleKey.DOCUMENTS, label: 'Files', mcp_prefix: 'documents', manage_permission: 'documents.trash.manage', delete_permissions: ['documents.documents.delete', 'documents.documents.restore', 'documents.folders.manage'] },
    { module: ModuleKey.TIME_TRACKING, label: 'Time', mcp_prefix: 'time', manage_permission: 'time.trash.manage', delete_permissions: ['time.entries.delete_own', 'time.entries.update_team'] },
    { module: ModuleKey.CALENDAR, label: 'Calendar', mcp_prefix: 'calendar', manage_permission: 'calendar.trash.manage', delete_permissions: ['calendar.events.delete_own', 'calendar.events.manage'] },
    { module: ModuleKey.AUTOMATION, label: 'Automation', mcp_prefix: 'automation', manage_permission: 'automation.trash.manage', delete_permissions: ['automation.rules.delete'] },
    { module: ModuleKey.BOARDS, label: 'Boards', mcp_prefix: 'boards', manage_permission: 'boards.trash.manage', delete_permissions: ['boards.boards.delete', 'boards.boards.manage_all', 'boards.boards.create'] },
];

export const TRASH_APP_BY_MODULE = new Map(TRASH_APPS.map((a) => [a.module, a]));

/** Every key that opens a trash endpoint at all; the service narrows per app and record type. */
export const TRASH_ACCESS_PERMISSIONS = [...new Set(TRASH_APPS.flatMap((a) => [a.manage_permission, ...a.delete_permissions]))];
export const TRASH_MANAGE_PERMISSIONS = TRASH_APPS.map((a) => a.manage_permission);

/** Organization default for a new organization (also the column default). */
export const DEFAULT_TRASH_RETENTION_DAYS = 30;
/** Allowed periods (days); null = keep until someone empties the trash. */
export const MIN_TRASH_RETENTION_DAYS = 1;
export const MAX_TRASH_RETENTION_DAYS = 3650;
