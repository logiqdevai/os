import { ModuleKey, RoleType, ScopeType } from '../../src/generated/prisma';

/**
 * Permission catalog — docs/features/01-users-organizations-permissions.md §46–47.
 * Key format: `<module>.<resource>.<action>`. Modules declare their own entries; this file
 * holds the identity/administration entries plus the baseline every module needs so that
 * role templates can be seeded before the other modules exist.
 */

export interface PermissionSeed {
  key: string;
  module: ModuleKey;
  resource: string;
  action: string;
  description?: string;
  is_sensitive?: boolean;
  is_field_level?: boolean;
}

const crud = (module: ModuleKey, prefix: string, resource: string, extra: string[] = [], sensitive: string[] = []) =>
  ['read', 'create', 'update', 'delete', 'archive', 'export', ...extra].map<PermissionSeed>((action) => ({
    key: `${prefix}.${resource}.${action}`,
    module,
    resource,
    action,
    is_sensitive: sensitive.includes(action) || action === 'export' || action === 'delete',
  }));

const CATALOG_ENTRIES: PermissionSeed[] = [
  // --- Administration (01 §105) -------------------------------------------------
  { key: 'organizations.settings.manage', module: ModuleKey.ADMINISTRATION, resource: 'settings', action: 'manage', is_sensitive: true },
  { key: 'organizations.branding.manage', module: ModuleKey.ADMINISTRATION, resource: 'branding', action: 'manage' },
  { key: 'organizations.security.manage', module: ModuleKey.ADMINISTRATION, resource: 'security', action: 'manage', is_sensitive: true },
  { key: 'organizations.billing.manage', module: ModuleKey.ADMINISTRATION, resource: 'billing', action: 'manage', is_sensitive: true },
  // 01 §157-§160: read = connections, status, key hints, usage (never secrets); manage = connect, rotate, disable, disconnect, set defaults.
  { key: 'organizations.integrations.read', module: ModuleKey.ADMINISTRATION, resource: 'integrations', action: 'read' },
  { key: 'organizations.integrations.manage', module: ModuleKey.ADMINISTRATION, resource: 'integrations', action: 'manage', is_sensitive: true },
  { key: 'organizations.modules.manage', module: ModuleKey.ADMINISTRATION, resource: 'modules', action: 'manage', is_sensitive: true },
  { key: 'organizations.organization.delete', module: ModuleKey.ADMINISTRATION, resource: 'organization', action: 'delete', is_sensitive: true },
  // 01 §149: start a new organization from this one, copying the chosen categories (each also needs its own read key).
  { key: 'organizations.organization.copy', module: ModuleKey.ADMINISTRATION, resource: 'organization', action: 'copy', is_sensitive: true },
  { key: 'organizations.domains.manage', module: ModuleKey.ADMINISTRATION, resource: 'domains', action: 'manage', is_sensitive: true },
  { key: 'organizations.sso.manage', module: ModuleKey.ADMINISTRATION, resource: 'sso', action: 'manage', is_sensitive: true },
  { key: 'organizations.api_keys.manage', module: ModuleKey.ADMINISTRATION, resource: 'api_keys', action: 'manage', is_sensitive: true },
  { key: 'organizations.service_accounts.manage', module: ModuleKey.ADMINISTRATION, resource: 'service_accounts', action: 'manage', is_sensitive: true },
  { key: 'organizations.api_activity.read', module: ModuleKey.ADMINISTRATION, resource: 'api_activity', action: 'read', is_sensitive: true, description: 'Agent & API activity: MCP tool calls and REST API requests made outside the app (API keys, service accounts, MCP clients), and confirming sensitive agent calls.' },
  // 01 §157 — Admin → AI usage: every AI call on the organization's own provider keys, with spend per feature and per person.
  { key: 'organizations.ai_usage.read', module: ModuleKey.ADMINISTRATION, resource: 'ai_usage', action: 'read', is_sensitive: true, description: 'AI usage: statistics and the list of AI calls made on the organization\'s own AI keys (spend, tokens and failures by feature, app, model and person, spend limits). Never prompts or answers.' },
  { key: 'organizations.mcp_connections.read', module: ModuleKey.ADMINISTRATION, resource: 'mcp_connections', action: 'read', description: 'See every member\'s MCP connections (OAuth-connected MCP clients). Everyone sees their own.' },
  { key: 'organizations.mcp_connections.manage', module: ModuleKey.ADMINISTRATION, resource: 'mcp_connections', action: 'manage', is_sensitive: true, description: 'Revoke any member\'s MCP connection. Everyone can revoke their own.' },
  // 01 §75 — organization policy for MCP tools that change data, for every caller (MCP clients, the in-app assistant, service accounts, API keys). Members set their own modes without a permission. Owner and Admin get it through `*`.
  { key: 'organizations.mcp_tools.manage', module: ModuleKey.ADMINISTRATION, resource: 'mcp_tools', action: 'manage', is_sensitive: true, description: 'Set the organization policy for MCP tools that change data, for every AI agent (Claude, ChatGPT and other MCP clients, the in-app assistant, service accounts and API keys): block a tool, or require confirmation every time.' },
  { key: 'organizations.audit.read', module: ModuleKey.ADMINISTRATION, resource: 'audit', action: 'read', is_sensitive: true },
  { key: 'organizations.access_reviews.read', module: ModuleKey.ADMINISTRATION, resource: 'access_reviews', action: 'read', is_sensitive: true },
  { key: 'organizations.access_reviews.manage', module: ModuleKey.ADMINISTRATION, resource: 'access_reviews', action: 'manage', is_sensitive: true },
  // Reviewers decide only the items assigned to them (AccessReviewItem.reviewer_membership_id); they do not need manage.
  { key: 'organizations.access_reviews.decide', module: ModuleKey.ADMINISTRATION, resource: 'access_reviews', action: 'decide', is_sensitive: true },
  // Platform data retention and legal hold (01 §134); replaces the borrowed organizations.settings.manage.
  { key: 'organizations.retention.manage', module: ModuleKey.ADMINISTRATION, resource: 'retention', action: 'manage', is_sensitive: true },

  // --- Users & members (01 §106–108, §131–133) ----------------------------------
  { key: 'users.members.read', module: ModuleKey.ADMINISTRATION, resource: 'members', action: 'read' },
  { key: 'users.members.invite', module: ModuleKey.ADMINISTRATION, resource: 'members', action: 'invite' },
  { key: 'users.members.manage', module: ModuleKey.ADMINISTRATION, resource: 'members', action: 'manage', is_sensitive: true },
  { key: 'users.members.offboard', module: ModuleKey.ADMINISTRATION, resource: 'members', action: 'offboard', is_sensitive: true },
  { key: 'users.members.remove', module: ModuleKey.ADMINISTRATION, resource: 'members', action: 'remove', is_sensitive: true },
  { key: 'users.members.transfer_ownership', module: ModuleKey.ADMINISTRATION, resource: 'members', action: 'transfer_ownership', is_sensitive: true },
  { key: 'users.external_collaborators.manage', module: ModuleKey.ADMINISTRATION, resource: 'external_collaborators', action: 'manage', is_sensitive: true },
  { key: 'users.sessions.read', module: ModuleKey.ADMINISTRATION, resource: 'sessions', action: 'read', is_sensitive: true },
  { key: 'users.sessions.revoke', module: ModuleKey.ADMINISTRATION, resource: 'sessions', action: 'revoke', is_sensitive: true },
  { key: 'users.roles.read', module: ModuleKey.ADMINISTRATION, resource: 'roles', action: 'read' },
  { key: 'users.roles.manage', module: ModuleKey.ADMINISTRATION, resource: 'roles', action: 'manage', is_sensitive: true },
  { key: 'users.roles.assign', module: ModuleKey.ADMINISTRATION, resource: 'roles', action: 'assign', is_sensitive: true },
  { key: 'users.permissions.read', module: ModuleKey.ADMINISTRATION, resource: 'permissions', action: 'read' },
  { key: 'users.permissions.grant', module: ModuleKey.ADMINISTRATION, resource: 'permissions', action: 'grant', is_sensitive: true },
  { key: 'users.permissions.simulate', module: ModuleKey.ADMINISTRATION, resource: 'permissions', action: 'simulate' },
  { key: 'users.delegations.manage', module: ModuleKey.ADMINISTRATION, resource: 'delegations', action: 'manage' },

  // --- Branches (01 §16–23, §62) ---------------------------------------------------
  { key: 'organizations.branches.read', module: ModuleKey.ADMINISTRATION, resource: 'branches', action: 'read' },
  { key: 'organizations.branches.manage', module: ModuleKey.ADMINISTRATION, resource: 'branches', action: 'manage', is_sensitive: true },
  { key: 'organizations.branches.members.manage', module: ModuleKey.ADMINISTRATION, resource: 'branches.members', action: 'manage' },
  { key: 'organizations.branches.settings.manage', module: ModuleKey.ADMINISTRATION, resource: 'branches.settings', action: 'manage' },

  // --- Teams (01 §40–43) -------------------------------------------------------------
  { key: 'organizations.teams.read', module: ModuleKey.ADMINISTRATION, resource: 'teams', action: 'read' },
  { key: 'organizations.teams.manage', module: ModuleKey.ADMINISTRATION, resource: 'teams', action: 'manage' },
  { key: 'organizations.teams.members.manage', module: ModuleKey.ADMINISTRATION, resource: 'teams.members', action: 'manage' },

  // --- Customer Portal identity (01 §79) --------------------------------------------
  { key: 'portal.users.manage', module: ModuleKey.CUSTOMER_PORTAL, resource: 'users', action: 'manage', is_sensitive: true },
  // Agency-side read and review keys (07 §16): read-only portal access, profile change review, preview as customer.
  { key: 'portal.users.read', module: ModuleKey.CUSTOMER_PORTAL, resource: 'users', action: 'read' },
  { key: 'portal.activity.read', module: ModuleKey.CUSTOMER_PORTAL, resource: 'activity', action: 'read' },
  { key: 'portal.profile_changes.review', module: ModuleKey.CUSTOMER_PORTAL, resource: 'profile_changes', action: 'review', is_sensitive: true },
  { key: 'portal.preview.use', module: ModuleKey.CUSTOMER_PORTAL, resource: 'preview', action: 'use' },
  { key: 'portal.projects.read', module: ModuleKey.CUSTOMER_PORTAL, resource: 'projects', action: 'read' },
  { key: 'portal.deliverables.approve', module: ModuleKey.CUSTOMER_PORTAL, resource: 'deliverables', action: 'approve' },
  { key: 'portal.requests.create', module: ModuleKey.CUSTOMER_PORTAL, resource: 'requests', action: 'create' },
  // 07 — see the company's support requests and their replies (read-only portal users included).
  { key: 'portal.requests.read', module: ModuleKey.CUSTOMER_PORTAL, resource: 'requests', action: 'read' },
  { key: 'portal.documents.read', module: ModuleKey.CUSTOMER_PORTAL, resource: 'documents', action: 'read' },
  { key: 'portal.documents.upload', module: ModuleKey.CUSTOMER_PORTAL, resource: 'documents', action: 'upload' },
  { key: 'portal.proposals.read', module: ModuleKey.CUSTOMER_PORTAL, resource: 'proposals', action: 'read' },
  { key: 'portal.proposals.accept', module: ModuleKey.CUSTOMER_PORTAL, resource: 'proposals', action: 'accept', is_sensitive: true },
  { key: 'portal.contracts.read', module: ModuleKey.CUSTOMER_PORTAL, resource: 'contracts', action: 'read' },
  { key: 'portal.contracts.sign', module: ModuleKey.CUSTOMER_PORTAL, resource: 'contracts', action: 'sign', is_sensitive: true },
  { key: 'portal.invoices.read', module: ModuleKey.CUSTOMER_PORTAL, resource: 'invoices', action: 'read' },
  { key: 'portal.invoices.pay', module: ModuleKey.CUSTOMER_PORTAL, resource: 'invoices', action: 'pay', is_sensitive: true },
  { key: 'portal.subscriptions.manage', module: ModuleKey.CUSTOMER_PORTAL, resource: 'subscriptions', action: 'manage', is_sensitive: true },
  { key: 'portal.conversations.participate', module: ModuleKey.CUSTOMER_PORTAL, resource: 'conversations', action: 'participate' },
  { key: 'portal.settings.manage', module: ModuleKey.CUSTOMER_PORTAL, resource: 'settings', action: 'manage' },

  // --- Baseline entries for other modules (01 §46 examples). Each module extends its own
  //     set in its own spec; only the resources named in 01 are seeded here.
  // --- 02 CRM (02 §21) ---------------------------------------------------------------
  ...crud(ModuleKey.CRM, 'crm', 'companies', ['merge', 'assign']),
  ...crud(ModuleKey.CRM, 'crm', 'contacts', ['merge', 'assign']),
  ...crud(ModuleKey.CRM, 'crm', 'leads', ['convert', 'assign', 'merge']),
  // approve_discount: order-level discount above the member's CrmDiscountPolicy limit (02 §10).
  ...crud(ModuleKey.CRM, 'crm', 'deals', ['assign', 'change_stage', 'merge', 'approve_discount'], ['approve_discount']),
  ...crud(ModuleKey.CRM, 'crm', 'activities'),
  { key: 'crm.notes.private.read', module: ModuleKey.CRM, resource: 'notes.private', action: 'read', is_sensitive: true },
  { key: 'crm.financials.read', module: ModuleKey.CRM, resource: 'financials', action: 'read', is_sensitive: true },
  { key: 'crm.pipelines.manage', module: ModuleKey.CRM, resource: 'pipelines', action: 'manage' },
  { key: 'crm.settings.manage', module: ModuleKey.CRM, resource: 'settings', action: 'manage', description: 'Lead sources, lead statuses, lifecycle stages, assignment rules.' },
  { key: 'crm.records.import', module: ModuleKey.CRM, resource: 'records', action: 'import', is_sensitive: true },
  { key: 'crm.records.export', module: ModuleKey.CRM, resource: 'records', action: 'export', is_sensitive: true },
  { key: 'crm.dashboards.read', module: ModuleKey.CRM, resource: 'dashboards', action: 'read' },
  { key: 'crm.forecast.read', module: ModuleKey.CRM, resource: 'forecast', action: 'read' },
  // 02 §11, §32, §33: sales targets (pipeline coverage, attainment), dashboard layouts by role/team, lead-scoring rules.
  { key: 'crm.targets.read', module: ModuleKey.CRM, resource: 'targets', action: 'read' },
  { key: 'crm.targets.manage', module: ModuleKey.CRM, resource: 'targets', action: 'manage', is_sensitive: true },
  { key: 'crm.dashboards.manage', module: ModuleKey.CRM, resource: 'dashboards', action: 'manage' },
  { key: 'crm.scoring_rules.manage', module: ModuleKey.CRM, resource: 'scoring_rules', action: 'manage' },
  // 02 §33: scheduled email delivery of saved reports (data leaves the app, so sensitive).
  { key: 'crm.reports.schedule', module: ModuleKey.CRM, resource: 'reports', action: 'schedule', is_sensitive: true },
  // Platform custom fields, tags and saved views are defined by 02 §24–29.
  { key: 'platform.custom_fields.manage', module: ModuleKey.ADMINISTRATION, resource: 'custom_fields', action: 'manage', is_sensitive: true },
  { key: 'platform.tags.manage', module: ModuleKey.ADMINISTRATION, resource: 'tags', action: 'manage' },
  { key: 'platform.saved_views.manage_shared', module: ModuleKey.ADMINISTRATION, resource: 'saved_views', action: 'manage_shared' },
  // 21 — the Guide (product documentation) through MCP; the web Guide itself is public.
  { key: 'platform.help.read', module: ModuleKey.ADMINISTRATION, resource: 'help', action: 'read', description: 'Read the Logiqdev OS Guide (product documentation) through MCP clients and the AI assistant.' },
  // 21 — the in-app AI assistant. Its tool calls still need each tool's own permission; spend goes to the organization's default AI connection.
  { key: 'platform.assistant.use', module: ModuleKey.ADMINISTRATION, resource: 'assistant', action: 'use', description: 'Chat with the in-app AI assistant. It answers from the Guide and acts only with your own permissions, using the organization\'s AI key.' },
  // --- 05 Projects (05 §10) ----------------------------------------------------------
  ...crud(ModuleKey.PROJECTS, 'projects', 'projects', ['manage_members', 'manage_budgets', 'complete', 'reopen']),
  { key: 'projects.finance.read', module: ModuleKey.PROJECTS, resource: 'finance', action: 'read', is_sensitive: true },
  { key: 'projects.milestones.manage', module: ModuleKey.PROJECTS, resource: 'milestones', action: 'manage' },
  { key: 'projects.workstreams.manage', module: ModuleKey.PROJECTS, resource: 'workstreams', action: 'manage' },
  { key: 'projects.deliverables.manage', module: ModuleKey.PROJECTS, resource: 'deliverables', action: 'manage' },
  // Record a customer's acceptance on their behalf (07 §7); the acceptance_record keeps the acting member.
  { key: 'projects.deliverables.accept_on_behalf', module: ModuleKey.PROJECTS, resource: 'deliverables', action: 'accept_on_behalf', is_sensitive: true },
  { key: 'projects.risks.manage', module: ModuleKey.PROJECTS, resource: 'risks', action: 'manage' },
  { key: 'projects.issues.manage', module: ModuleKey.PROJECTS, resource: 'issues', action: 'manage' },
  { key: 'projects.dependencies.manage', module: ModuleKey.PROJECTS, resource: 'dependencies', action: 'manage' },
  { key: 'projects.change_requests.manage', module: ModuleKey.PROJECTS, resource: 'change_requests', action: 'manage' },
  { key: 'projects.change_requests.approve', module: ModuleKey.PROJECTS, resource: 'change_requests', action: 'approve', is_sensitive: true },
  { key: 'projects.gates.decide', module: ModuleKey.PROJECTS, resource: 'gates', action: 'decide', is_sensitive: true },
  { key: 'projects.status_updates.publish', module: ModuleKey.PROJECTS, resource: 'status_updates', action: 'publish' },
  { key: 'projects.internal_notes.read', module: ModuleKey.PROJECTS, resource: 'internal_notes', action: 'read' },
  { key: 'projects.settings.manage', module: ModuleKey.PROJECTS, resource: 'settings', action: 'manage', description: 'Project types, statuses, templates.' },
  { key: 'projects.portfolio.read', module: ModuleKey.PROJECTS, resource: 'portfolio', action: 'read' },
  // --- 06 Tasks (06 §15) --------------------------------------------------------------
  ...crud(ModuleKey.TASKS, 'tasks', 'tasks', ['assign']),
  { key: 'tasks.comments.internal.read', module: ModuleKey.TASKS, resource: 'comments.internal', action: 'read' },
  { key: 'tasks.workflows.manage', module: ModuleKey.TASKS, resource: 'workflows', action: 'manage', description: 'Statuses, types, labels, transitions.' },
  { key: 'tasks.cycles.manage', module: ModuleKey.TASKS, resource: 'cycles', action: 'manage' },
  { key: 'tasks.releases.manage', module: ModuleKey.TASKS, resource: 'releases', action: 'manage' },
  { key: 'tasks.bulk.execute', module: ModuleKey.TASKS, resource: 'bulk', action: 'execute' },
  { key: 'tasks.workload.read', module: ModuleKey.TASKS, resource: 'workload', action: 'read' },
  // --- 04 Contracts (04 §67) --------------------------------------------------------
  ...crud(ModuleKey.CONTRACTS, 'contracts', 'contracts', ['review', 'approve', 'amend', 'renew', 'terminate'], ['approve', 'terminate']),
  { key: 'contracts.confidential_terms.read', module: ModuleKey.CONTRACTS, resource: 'confidential_terms', action: 'read', is_sensitive: true, is_field_level: true },
  { key: 'contracts.versions.create', module: ModuleKey.CONTRACTS, resource: 'versions', action: 'create' },
  { key: 'contracts.signatures.send', module: ModuleKey.CONTRACTS, resource: 'signatures', action: 'send', is_sensitive: true },
  { key: 'contracts.signatures.cancel', module: ModuleKey.CONTRACTS, resource: 'signatures', action: 'cancel', is_sensitive: true },
  { key: 'contracts.signatures.read', module: ModuleKey.CONTRACTS, resource: 'signatures', action: 'read' },
  { key: 'contracts.templates.manage', module: ModuleKey.CONTRACTS, resource: 'templates', action: 'manage', is_sensitive: true },
  { key: 'contracts.clauses.manage', module: ModuleKey.CONTRACTS, resource: 'clauses', action: 'manage', is_sensitive: true },
  { key: 'contracts.types.manage', module: ModuleKey.CONTRACTS, resource: 'types', action: 'manage' },
  { key: 'contracts.approval_rules.manage', module: ModuleKey.CONTRACTS, resource: 'approval_rules', action: 'manage', is_sensitive: true },
  { key: 'contracts.obligations.manage', module: ModuleKey.CONTRACTS, resource: 'obligations', action: 'manage' },
  { key: 'contracts.comments.internal.read', module: ModuleKey.CONTRACTS, resource: 'comments.internal', action: 'read' },
  { key: 'contracts.knowledge.search', module: ModuleKey.CONTRACTS, resource: 'knowledge', action: 'search' },
  // --- 03 Proposals ------------------------------------------------------------------
  ...crud(ModuleKey.PROPOSALS, 'proposals', 'proposals', ['approve', 'send', 'convert', 'cancel'], ['approve', 'convert']),
  { key: 'proposals.templates.manage', module: ModuleKey.PROPOSALS, resource: 'templates', action: 'manage' },
  { key: 'proposals.comments.internal.read', module: ModuleKey.PROPOSALS, resource: 'comments.internal', action: 'read' },
  { key: 'proposals.analytics.read', module: ModuleKey.PROPOSALS, resource: 'analytics', action: 'read' },
  { key: 'proposals.ai.generate', module: ModuleKey.PROPOSALS, resource: 'ai', action: 'generate' },
  { key: 'proposals.approval_rules.manage', module: ModuleKey.PROPOSALS, resource: 'approval_rules', action: 'manage', is_sensitive: true },
  // --- 08 Finance ---------------------------------------------------------------------
  ...crud(ModuleKey.FINANCE, 'finance', 'invoices', ['approve', 'send', 'void'], ['approve', 'void']),
  { key: 'finance.payments.read', module: ModuleKey.FINANCE, resource: 'payments', action: 'read', is_sensitive: true },
  { key: 'finance.payments.record', module: ModuleKey.FINANCE, resource: 'payments', action: 'record', is_sensitive: true },
  { key: 'finance.payments.refund', module: ModuleKey.FINANCE, resource: 'payments', action: 'refund', is_sensitive: true },
  { key: 'finance.credit_notes.manage', module: ModuleKey.FINANCE, resource: 'credit_notes', action: 'manage', is_sensitive: true },
  { key: 'finance.subscriptions.read', module: ModuleKey.FINANCE, resource: 'subscriptions', action: 'read' },
  { key: 'finance.subscriptions.manage', module: ModuleKey.FINANCE, resource: 'subscriptions', action: 'manage', is_sensitive: true },
  { key: 'finance.billing_profiles.manage', module: ModuleKey.FINANCE, resource: 'billing_profiles', action: 'manage', is_sensitive: true },
  { key: 'finance.catalog.read', module: ModuleKey.FINANCE, resource: 'catalog', action: 'read' },
  { key: 'finance.catalog.manage', module: ModuleKey.FINANCE, resource: 'catalog', action: 'manage', description: 'Products, prices, tax rates, coupons.' },
  { key: 'finance.dunning.manage', module: ModuleKey.FINANCE, resource: 'dunning', action: 'manage' },
  { key: 'finance.project_billing.manage', module: ModuleKey.FINANCE, resource: 'project_billing', action: 'manage' },
  { key: 'finance.reports.read', module: ModuleKey.FINANCE, resource: 'reports', action: 'read', is_sensitive: true },
  { key: 'finance.payment_providers.manage', module: ModuleKey.FINANCE, resource: 'payment_providers', action: 'manage', is_sensitive: true, description: 'Connect, configure, route and disconnect payment providers (Stripe, Viva Wallet, PayPal …).' },
  ...crud(ModuleKey.INCOME_EXPENSE, 'finance', 'expenses', ['approve'], ['approve']),
  ...crud(ModuleKey.SUPPORT, 'support', 'tickets', ['assign']),
  ...crud(ModuleKey.EMPLOYEES, 'employees', 'employees'),
  { key: 'employees.compensation.read', module: ModuleKey.EMPLOYEES, resource: 'compensation', action: 'read', is_sensitive: true, is_field_level: true },
  { key: 'employees.compensation.manage', module: ModuleKey.EMPLOYEES, resource: 'compensation', action: 'manage', is_sensitive: true, is_field_level: true },
  { key: 'employees.leave.approve', module: ModuleKey.EMPLOYEES, resource: 'leave', action: 'approve' },
  ...crud(ModuleKey.DOCUMENTS, 'documents', 'documents', ['share', 'approve']),
  { key: 'documents.vault.read', module: ModuleKey.DOCUMENTS, resource: 'vault', action: 'read', is_sensitive: true },
  { key: 'documents.vault.reveal', module: ModuleKey.DOCUMENTS, resource: 'vault', action: 'reveal', is_sensitive: true },
  { key: 'documents.vault.manage', module: ModuleKey.DOCUMENTS, resource: 'vault', action: 'manage', is_sensitive: true },
  { key: 'messaging.channels.manage', module: ModuleKey.MESSAGING, resource: 'channels', action: 'manage' },
  { key: 'messaging.messages.delete_any', module: ModuleKey.MESSAGING, resource: 'messages', action: 'delete_any', is_sensitive: true },
  { key: 'messaging.external_users.manage', module: ModuleKey.MESSAGING, resource: 'external_users', action: 'manage', is_sensitive: true },
  { key: 'calendar.events.read', module: ModuleKey.CALENDAR, resource: 'events', action: 'read' },
  { key: 'calendar.events.manage', module: ModuleKey.CALENDAR, resource: 'events', action: 'manage' },
  { key: 'time.entries.read_all', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'read_all' },
  { key: 'time.entries.approve', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'approve' },
  { key: 'notifications.defaults.manage', module: ModuleKey.NOTIFICATIONS, resource: 'defaults', action: 'manage' },
  { key: 'automation.rules.manage', module: ModuleKey.AUTOMATION, resource: 'rules', action: 'manage', is_sensitive: true },
  { key: 'docs.pages.read', module: ModuleKey.BUSINESS_DOCS, resource: 'pages', action: 'read' },
  // 15 §4 — expose a page to customers (portal / help center). Pages have no draft/publish step: every edit is live.
  { key: 'docs.pages.share_customers', module: ModuleKey.BUSINESS_DOCS, resource: 'pages', action: 'share_customers', is_sensitive: true },
  // --- Added from the feature specs' permission sections and module scopes (08–20) --------------------
  ...crud(ModuleKey.COMMUNICATION, 'communications', 'messages', ['send'], ['send']),
  ...crud(ModuleKey.COMMUNICATION, 'communications', 'templates'),
  ...crud(ModuleKey.COMMUNICATION, 'communications', 'campaigns', ['send', 'approve'], ['send', 'approve']),
  ...crud(ModuleKey.COMMUNICATION, 'communications', 'segments'),
  ...crud(ModuleKey.INCOME_EXPENSE, 'finance', 'income'),
  ...crud(ModuleKey.SUPPORT, 'support', 'conversations', ['assign', 'reply', 'close']),
  ...crud(ModuleKey.SUPPORT, 'support', 'knowledge', ['publish'], ['publish']),
  ...crud(ModuleKey.BUSINESS_DOCS, 'docs', 'forms', ['assign', 'review']),
  // 15 §5b — polls (Docs), shared and voted on in messages. The owner manages their own poll with docs.polls.create.
  ...crud(ModuleKey.BUSINESS_DOCS, 'docs', 'polls', ['vote']),
  { key: 'finance.dashboard.read', module: ModuleKey.FINANCE, resource: 'dashboard', action: 'read', is_sensitive: true },
  { key: 'finance.invoice_templates.manage', module: ModuleKey.FINANCE, resource: 'invoice_templates', action: 'manage' },
  { key: 'finance.adjustments.manage', module: ModuleKey.FINANCE, resource: 'adjustments', action: 'manage', is_sensitive: true },
  { key: 'finance.adjustments.approve', module: ModuleKey.FINANCE, resource: 'adjustments', action: 'approve', is_sensitive: true, description: 'Approve credit notes and write-offs requested under a finance approval rule.' },
  { key: 'finance.refunds.approve', module: ModuleKey.FINANCE, resource: 'refunds', action: 'approve', is_sensitive: true, description: 'Approve refunds requested with finance.payments.refund; the requester cannot approve their own.' },
  { key: 'finance.approval_rules.manage', module: ModuleKey.FINANCE, resource: 'approval_rules', action: 'manage', is_sensitive: true, description: 'Amount thresholds and approver steps for invoices, refunds, credit notes, write-offs, ledger records and expense claims.' },
  { key: 'finance.payment_links.manage', module: ModuleKey.FINANCE, resource: 'payment_links', action: 'manage', is_sensitive: true, description: 'Create, edit, disable and share payment links.' },
  { key: 'finance.disputes.manage', module: ModuleKey.FINANCE, resource: 'disputes', action: 'manage', is_sensitive: true, description: 'Respond to payment disputes and submit evidence.' },
  { key: 'finance.reports.export', module: ModuleKey.FINANCE, resource: 'reports', action: 'export', is_sensitive: true, description: 'Export finance and ledger reports to PDF, Excel and CSV.' },
  { key: 'finance.reports.manage', module: ModuleKey.FINANCE, resource: 'reports', action: 'manage', description: 'Save report definitions and schedule e-mailed report delivery.' },
  { key: 'finance.categories.manage', module: ModuleKey.INCOME_EXPENSE, resource: 'categories', action: 'manage' },
  { key: 'finance.vat.read', module: ModuleKey.INCOME_EXPENSE, resource: 'vat', action: 'read' },
  { key: 'finance.vat.manage', module: ModuleKey.INCOME_EXPENSE, resource: 'vat', action: 'manage', is_sensitive: true },
  { key: 'finance.periods.manage', module: ModuleKey.INCOME_EXPENSE, resource: 'periods', action: 'manage', is_sensitive: true },
  { key: 'finance.payroll.read', module: ModuleKey.INCOME_EXPENSE, resource: 'payroll', action: 'read', is_sensitive: true },
  { key: 'finance.payroll.manage', module: ModuleKey.INCOME_EXPENSE, resource: 'payroll', action: 'manage', is_sensitive: true },
  { key: 'finance.recurring_expenses.manage', module: ModuleKey.INCOME_EXPENSE, resource: 'recurring_expenses', action: 'manage' },
  { key: 'finance.invoice_imports.review', module: ModuleKey.INCOME_EXPENSE, resource: 'invoice_imports', action: 'review' },
  { key: 'finance.profit_loss.read', module: ModuleKey.INCOME_EXPENSE, resource: 'profit_loss', action: 'read', is_sensitive: true },
  { key: 'finance.profitability.read', module: ModuleKey.INCOME_EXPENSE, resource: 'profitability', action: 'read', is_sensitive: true },
  { key: 'finance.ledger_settings.manage', module: ModuleKey.INCOME_EXPENSE, resource: 'ledger_settings', action: 'manage', is_sensitive: true },
  { key: 'finance.budgets.read', module: ModuleKey.INCOME_EXPENSE, resource: 'budgets', action: 'read' },
  { key: 'finance.budgets.manage', module: ModuleKey.INCOME_EXPENSE, resource: 'budgets', action: 'manage' },
  { key: 'finance.recurring_expenses.read', module: ModuleKey.INCOME_EXPENSE, resource: 'recurring_expenses', action: 'read' },
  { key: 'finance.expense_claims.create_own', module: ModuleKey.INCOME_EXPENSE, resource: 'expense_claims', action: 'create_own' },
  { key: 'finance.expense_claims.read_own', module: ModuleKey.INCOME_EXPENSE, resource: 'expense_claims', action: 'read_own' },
  { key: 'finance.expense_claims.read', module: ModuleKey.INCOME_EXPENSE, resource: 'expense_claims', action: 'read', is_sensitive: true },
  { key: 'finance.expense_claims.approve', module: ModuleKey.INCOME_EXPENSE, resource: 'expense_claims', action: 'approve', is_sensitive: true },
  { key: 'employees.leave.read_own', module: ModuleKey.EMPLOYEES, resource: 'leave', action: 'read_own' },
  { key: 'employees.leave.read_all', module: ModuleKey.EMPLOYEES, resource: 'leave', action: 'read_all' },
  { key: 'employees.leave.request_own', module: ModuleKey.EMPLOYEES, resource: 'leave', action: 'request_own' },
  { key: 'employees.leave.manage_policies', module: ModuleKey.EMPLOYEES, resource: 'leave', action: 'manage_policies', is_sensitive: true },
  { key: 'employees.leave.manage_balances', module: ModuleKey.EMPLOYEES, resource: 'leave', action: 'manage_balances', is_sensitive: true },
  { key: 'employees.attendance.read_own', module: ModuleKey.EMPLOYEES, resource: 'attendance', action: 'read_own' },
  { key: 'employees.attendance.read_all', module: ModuleKey.EMPLOYEES, resource: 'attendance', action: 'read_all' },
  { key: 'employees.attendance.record_own', module: ModuleKey.EMPLOYEES, resource: 'attendance', action: 'record_own' },
  { key: 'employees.attendance.manage', module: ModuleKey.EMPLOYEES, resource: 'attendance', action: 'manage', is_sensitive: true },
  { key: 'employees.skills.read', module: ModuleKey.EMPLOYEES, resource: 'skills', action: 'read' },
  { key: 'employees.skills.manage', module: ModuleKey.EMPLOYEES, resource: 'skills', action: 'manage' },
  { key: 'employees.performance.read_own', module: ModuleKey.EMPLOYEES, resource: 'performance', action: 'read_own' },
  { key: 'employees.performance.read_all', module: ModuleKey.EMPLOYEES, resource: 'performance', action: 'read_all', is_sensitive: true },
  { key: 'employees.performance.manage', module: ModuleKey.EMPLOYEES, resource: 'performance', action: 'manage', is_sensitive: true },
  { key: 'employees.documents.read', module: ModuleKey.EMPLOYEES, resource: 'documents', action: 'read', is_sensitive: true },
  { key: 'employees.documents.manage', module: ModuleKey.EMPLOYEES, resource: 'documents', action: 'manage', is_sensitive: true },
  { key: 'employees.hr_notes.read', module: ModuleKey.EMPLOYEES, resource: 'hr_notes', action: 'read', is_sensitive: true },
  { key: 'employees.hr_notes.manage', module: ModuleKey.EMPLOYEES, resource: 'hr_notes', action: 'manage', is_sensitive: true },
  { key: 'employees.capacity.read', module: ModuleKey.EMPLOYEES, resource: 'capacity', action: 'read' },
  { key: 'employees.directory.read', module: ModuleKey.EMPLOYEES, resource: 'directory', action: 'read' },
  { key: 'employees.availability.manage', module: ModuleKey.EMPLOYEES, resource: 'availability', action: 'manage' },
  { key: 'employees.profile.update_own', module: ModuleKey.EMPLOYEES, resource: 'profile', action: 'update_own' },
  // Added for 10 gaps: field-level identity / bank / personal contact data, equipment, offboarding, import, HR settings.
  { key: 'employees.personal_data.read', module: ModuleKey.EMPLOYEES, resource: 'personal_data', action: 'read', is_sensitive: true, is_field_level: true },
  { key: 'employees.personal_data.manage', module: ModuleKey.EMPLOYEES, resource: 'personal_data', action: 'manage', is_sensitive: true, is_field_level: true },
  { key: 'employees.equipment.read', module: ModuleKey.EMPLOYEES, resource: 'equipment', action: 'read' },
  { key: 'employees.equipment.manage', module: ModuleKey.EMPLOYEES, resource: 'equipment', action: 'manage' },
  { key: 'employees.employees.offboard', module: ModuleKey.EMPLOYEES, resource: 'employees', action: 'offboard', is_sensitive: true },
  { key: 'employees.employees.import', module: ModuleKey.EMPLOYEES, resource: 'employees', action: 'import', is_sensitive: true },
  { key: 'employees.settings.manage', module: ModuleKey.EMPLOYEES, resource: 'settings', action: 'manage', is_sensitive: true },
  { key: 'communications.sender_identities.manage', module: ModuleKey.COMMUNICATION, resource: 'sender_identities', action: 'manage', is_sensitive: true },
  { key: 'communications.suppressions.manage', module: ModuleKey.COMMUNICATION, resource: 'suppressions', action: 'manage', is_sensitive: true },
  { key: 'communications.analytics.read', module: ModuleKey.COMMUNICATION, resource: 'analytics', action: 'read' },
  { key: 'communications.settings.manage', module: ModuleKey.COMMUNICATION, resource: 'settings', action: 'manage', is_sensitive: true },
  // Added for 11 gaps: recipient lists, consents / preference center, AI assist.
  ...crud(ModuleKey.COMMUNICATION, 'communications', 'recipient_lists'),
  { key: 'communications.consents.read', module: ModuleKey.COMMUNICATION, resource: 'consents', action: 'read' },
  { key: 'communications.consents.manage', module: ModuleKey.COMMUNICATION, resource: 'consents', action: 'manage', is_sensitive: true },
  { key: 'communications.ai.use', module: ModuleKey.COMMUNICATION, resource: 'ai', action: 'use' },
  { key: 'messaging.settings.manage', module: ModuleKey.MESSAGING, resource: 'settings', action: 'manage', is_sensitive: true },
  { key: 'messaging.users.manage', module: ModuleKey.MESSAGING, resource: 'users', action: 'manage' },
  { key: 'messaging.retention.manage', module: ModuleKey.MESSAGING, resource: 'retention', action: 'manage', is_sensitive: true },
  { key: 'messaging.integrations.manage', module: ModuleKey.MESSAGING, resource: 'integrations', action: 'manage', is_sensitive: true },
  { key: 'messaging.audit.read', module: ModuleKey.MESSAGING, resource: 'audit', action: 'read', is_sensitive: true },
  { key: 'messaging.data.export', module: ModuleKey.MESSAGING, resource: 'data', action: 'export', is_sensitive: true },
  { key: 'messaging.channels.read', module: ModuleKey.MESSAGING, resource: 'channels', action: 'read' },
  { key: 'messaging.channels.create', module: ModuleKey.MESSAGING, resource: 'channels', action: 'create' },
  { key: 'messaging.messages.read', module: ModuleKey.MESSAGING, resource: 'messages', action: 'read' },
  { key: 'messaging.messages.post', module: ModuleKey.MESSAGING, resource: 'messages', action: 'post' },
  { key: 'messaging.messages.pin', module: ModuleKey.MESSAGING, resource: 'messages', action: 'pin' },
  { key: 'messaging.channel_members.manage', module: ModuleKey.MESSAGING, resource: 'channel_members', action: 'manage' },
  // Added for 12 gaps: calls, admin read of private conversations, moderation, channel templates, analytics.
  { key: 'messaging.calls.start', module: ModuleKey.MESSAGING, resource: 'calls', action: 'start' },
  { key: 'messaging.messages.admin_read', module: ModuleKey.MESSAGING, resource: 'messages', action: 'admin_read', is_sensitive: true },
  { key: 'messaging.moderation.manage', module: ModuleKey.MESSAGING, resource: 'moderation', action: 'manage' },
  { key: 'messaging.templates.manage', module: ModuleKey.MESSAGING, resource: 'templates', action: 'manage' },
  { key: 'messaging.analytics.read', module: ModuleKey.MESSAGING, resource: 'analytics', action: 'read' },
  /** 12 §56 — set up keys, create and send end-to-end encrypted conversations and messages. */
  { key: 'messaging.encryption.use', module: ModuleKey.MESSAGING, resource: 'encryption', action: 'use' },
  /** 12 §11 — forward a message to other conversations (never encrypted or self-destructing ones). */
  { key: 'messaging.messages.forward', module: ModuleKey.MESSAGING, resource: 'messages', action: 'forward' },
  /** 12 §11 — schedule a message for later. */
  { key: 'messaging.messages.schedule', module: ModuleKey.MESSAGING, resource: 'messages', action: 'schedule' },
  /** 12 §11 — send self-destructing messages (a timer wipes them for everyone). */
  { key: 'messaging.messages.self_destruct', module: ModuleKey.MESSAGING, resource: 'messages', action: 'self_destruct' },
  /** 12 §56 — organization encryption policy, member key status, revoke a member's keys. */
  { key: 'messaging.encryption.manage', module: ModuleKey.MESSAGING, resource: 'encryption', action: 'manage', is_sensitive: true },
  { key: 'support.tickets.merge', module: ModuleKey.SUPPORT, resource: 'tickets', action: 'merge' },
  { key: 'support.tickets.escalate', module: ModuleKey.SUPPORT, resource: 'tickets', action: 'escalate' },
  { key: 'support.tickets.convert_to_task', module: ModuleKey.SUPPORT, resource: 'tickets', action: 'convert_to_task' },
  { key: 'support.sla_policies.manage', module: ModuleKey.SUPPORT, resource: 'sla_policies', action: 'manage' },
  { key: 'support.canned_responses.manage', module: ModuleKey.SUPPORT, resource: 'canned_responses', action: 'manage' },
  { key: 'support.inboxes.manage', module: ModuleKey.SUPPORT, resource: 'inboxes', action: 'manage' },
  { key: 'support.automation.manage', module: ModuleKey.SUPPORT, resource: 'automation', action: 'manage' },
  { key: 'support.ai.configure', module: ModuleKey.SUPPORT, resource: 'ai', action: 'configure', is_sensitive: true },
  { key: 'support.ai.use', module: ModuleKey.SUPPORT, resource: 'ai', action: 'use' },
  { key: 'support.analytics.read', module: ModuleKey.SUPPORT, resource: 'analytics', action: 'read' },
  { key: 'support.settings.manage', module: ModuleKey.SUPPORT, resource: 'settings', action: 'manage' },
  { key: 'support.csat.read', module: ModuleKey.SUPPORT, resource: 'csat', action: 'read' },
  // 13 §5 — publish customer-visible incident updates and portal announcements; 13 §1/§2 — read inboxes for pickers (manage stays for configuration).
  { key: 'support.incidents.publish', module: ModuleKey.SUPPORT, resource: 'incidents', action: 'publish', is_sensitive: true },
  { key: 'support.inboxes.read', module: ModuleKey.SUPPORT, resource: 'inboxes', action: 'read' },
  { key: 'notifications.templates.manage', module: ModuleKey.NOTIFICATIONS, resource: 'templates', action: 'manage' },
  { key: 'notifications.audit.read', module: ModuleKey.NOTIFICATIONS, resource: 'audit', action: 'read', is_sensitive: true },
  { key: 'notifications.preferences.manage_own', module: ModuleKey.NOTIFICATIONS, resource: 'preferences', action: 'manage_own' },
  { key: 'notifications.delivery_rules.manage', module: ModuleKey.NOTIFICATIONS, resource: 'delivery_rules', action: 'manage' },
  // 14 §4, §5, §7, §9, §14 — the own inbox is implicit for every recipient (no key); the keys below are administrative.
  { key: 'notifications.event_types.manage', module: ModuleKey.NOTIFICATIONS, resource: 'event_types', action: 'manage' },
  { key: 'notifications.settings.manage', module: ModuleKey.NOTIFICATIONS, resource: 'settings', action: 'manage' },
  { key: 'notifications.deliveries.retry', module: ModuleKey.NOTIFICATIONS, resource: 'deliveries', action: 'retry' },
  { key: 'notifications.activity.read', module: ModuleKey.NOTIFICATIONS, resource: 'activity', action: 'read' },
  { key: 'notifications.announcements.manage', module: ModuleKey.NOTIFICATIONS, resource: 'announcements', action: 'manage', is_sensitive: true },
  // 14 §16 — organization-wide notification analytics (counts and rates only, no notification content).
  { key: 'notifications.analytics.read', module: ModuleKey.NOTIFICATIONS, resource: 'analytics', action: 'read' },
  { key: 'docs.pages.create', module: ModuleKey.BUSINESS_DOCS, resource: 'pages', action: 'create' },
  { key: 'docs.pages.update', module: ModuleKey.BUSINESS_DOCS, resource: 'pages', action: 'update' },
  { key: 'docs.pages.archive', module: ModuleKey.BUSINESS_DOCS, resource: 'pages', action: 'archive' },
  { key: 'docs.pages.delete', module: ModuleKey.BUSINESS_DOCS, resource: 'pages', action: 'delete', is_sensitive: true },
  { key: 'docs.spaces.manage', module: ModuleKey.BUSINESS_DOCS, resource: 'spaces', action: 'manage' },
  { key: 'docs.forms.anonymous_responses.read', module: ModuleKey.BUSINESS_DOCS, resource: 'forms.anonymous_responses', action: 'read', is_sensitive: true },
  { key: 'docs.ai.query', module: ModuleKey.BUSINESS_DOCS, resource: 'ai', action: 'query' },
  { key: 'docs.checklists.manage', module: ModuleKey.BUSINESS_DOCS, resource: 'checklists', action: 'manage' },
  // 15 §2, §7, §10 — reader / search analytics, page import, page / subtree / space export.
  { key: 'docs.analytics.read', module: ModuleKey.BUSINESS_DOCS, resource: 'analytics', action: 'read' },
  { key: 'docs.pages.import', module: ModuleKey.BUSINESS_DOCS, resource: 'pages', action: 'import' },
  { key: 'docs.pages.export', module: ModuleKey.BUSINESS_DOCS, resource: 'pages', action: 'export', is_sensitive: true },
  { key: 'documents.folders.manage', module: ModuleKey.DOCUMENTS, resource: 'folders', action: 'manage' },
  { key: 'documents.retention.manage', module: ModuleKey.DOCUMENTS, resource: 'retention', action: 'manage', is_sensitive: true },
  { key: 'documents.categories.manage', module: ModuleKey.DOCUMENTS, resource: 'categories', action: 'manage' },
  { key: 'documents.deletions.approve', module: ModuleKey.DOCUMENTS, resource: 'deletions', action: 'approve', is_sensitive: true },
  { key: 'documents.storage.manage', module: ModuleKey.DOCUMENTS, resource: 'storage', action: 'manage', is_sensitive: true },
  { key: 'documents.documents.restore', module: ModuleKey.DOCUMENTS, resource: 'documents', action: 'restore' },
  { key: 'documents.legal_hold.manage', module: ModuleKey.DOCUMENTS, resource: 'legal_hold', action: 'manage', is_sensitive: true, description: 'Place or release a legal hold on a document or folder (separate from retention policy administration).' },
  { key: 'documents.templates.read', module: ModuleKey.DOCUMENTS, resource: 'templates', action: 'read' },
  { key: 'documents.templates.manage', module: ModuleKey.DOCUMENTS, resource: 'templates', action: 'manage' },
  { key: 'time.entries.create_own', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'create_own' },
  { key: 'time.entries.read_own', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'read_own' },
  { key: 'time.entries.read_team', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'read_team' },
  { key: 'time.entries.update_own', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'update_own' },
  { key: 'time.entries.unlock', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'unlock', is_sensitive: true },
  { key: 'time.rates.read', module: ModuleKey.TIME_TRACKING, resource: 'rates', action: 'read', is_sensitive: true },
  { key: 'time.rates.manage', module: ModuleKey.TIME_TRACKING, resource: 'rates', action: 'manage', is_sensitive: true },
  { key: 'time.reports.read', module: ModuleKey.TIME_TRACKING, resource: 'reports', action: 'read' },
  { key: 'time.timesheets.submit_own', module: ModuleKey.TIME_TRACKING, resource: 'timesheets', action: 'submit_own' },
  { key: 'time.timesheets.approve', module: ModuleKey.TIME_TRACKING, resource: 'timesheets', action: 'approve' },
  { key: 'time.settings.manage', module: ModuleKey.TIME_TRACKING, resource: 'settings', action: 'manage' },
  { key: 'time.entries.delete_own', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'delete_own' },
  { key: 'time.entries.create_team', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'create_team', description: 'Log time on behalf of members of the team or project the actor manages.' },
  { key: 'time.entries.update_team', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'update_team', description: 'Correct time entries of members of the team or project the actor manages.' },
  { key: 'time.entries.export', module: ModuleKey.TIME_TRACKING, resource: 'entries', action: 'export', is_sensitive: true, description: 'Export time entries and reports, and schedule e-mailed reports.' },
  { key: 'time.imports.manage', module: ModuleKey.TIME_TRACKING, resource: 'imports', action: 'manage', is_sensitive: true },
  { key: 'calendar.availability.read', module: ModuleKey.CALENDAR, resource: 'availability', action: 'read' },
  { key: 'calendar.booking_links.manage', module: ModuleKey.CALENDAR, resource: 'booking_links', action: 'manage' },
  { key: 'calendar.calendars.manage', module: ModuleKey.CALENDAR, resource: 'calendars', action: 'manage' },
  { key: 'calendar.calendars.read_team', module: ModuleKey.CALENDAR, resource: 'calendars', action: 'read_team' },
  { key: 'calendar.events.create', module: ModuleKey.CALENDAR, resource: 'events', action: 'create' },
  { key: 'calendar.events.delete_own', module: ModuleKey.CALENDAR, resource: 'events', action: 'delete_own' },
  { key: 'calendar.events.read_own', module: ModuleKey.CALENDAR, resource: 'events', action: 'read_own' },
  { key: 'calendar.events.update_own', module: ModuleKey.CALENDAR, resource: 'events', action: 'update_own' },
  { key: 'calendar.sync.manage_own', module: ModuleKey.CALENDAR, resource: 'sync', action: 'manage_own' },
  { key: 'calendar.resources.manage', module: ModuleKey.CALENDAR, resource: 'resources', action: 'manage' },
  { key: 'calendar.availability.manage', module: ModuleKey.CALENDAR, resource: 'availability', action: 'manage', description: 'Edit availability schedules (own; organization / team schedules with wider scope).' },
  { key: 'calendar.event_types.manage', module: ModuleKey.CALENDAR, resource: 'event_types', action: 'manage' },
  { key: 'calendar.conferencing.manage', module: ModuleKey.CALENDAR, resource: 'conferencing', action: 'manage', is_sensitive: true, description: 'Connect and disconnect organization conferencing accounts.' },
  { key: 'calendar.bookings.read', module: ModuleKey.CALENDAR, resource: 'bookings', action: 'read' },
  { key: 'calendar.bookings.manage', module: ModuleKey.CALENDAR, resource: 'bookings', action: 'manage', description: 'Confirm, decline, cancel, reschedule and mark no-show on bookings.' },
  { key: 'calendar.sync.manage', module: ModuleKey.CALENDAR, resource: 'sync', action: 'manage', is_sensitive: true, description: 'Organization-level calendar connections (shared calendars); personal ones use sync.manage_own.' },
  { key: 'automation.rules.read', module: ModuleKey.AUTOMATION, resource: 'rules', action: 'read' },
  { key: 'automation.rules.create', module: ModuleKey.AUTOMATION, resource: 'rules', action: 'create' },
  { key: 'automation.rules.update', module: ModuleKey.AUTOMATION, resource: 'rules', action: 'update' },
  { key: 'automation.rules.delete', module: ModuleKey.AUTOMATION, resource: 'rules', action: 'delete', is_sensitive: true },
  { key: 'automation.rules.enable', module: ModuleKey.AUTOMATION, resource: 'rules', action: 'enable', is_sensitive: true },
  { key: 'automation.runs.read', module: ModuleKey.AUTOMATION, resource: 'runs', action: 'read' },
  { key: 'automation.service_accounts.manage', module: ModuleKey.AUTOMATION, resource: 'service_accounts', action: 'manage', is_sensitive: true },
  { key: 'automation.actions.destructive.enable', module: ModuleKey.AUTOMATION, resource: 'actions.destructive', action: 'enable', is_sensitive: true },
  { key: 'automation.webhooks.manage', module: ModuleKey.AUTOMATION, resource: 'webhooks', action: 'manage', is_sensitive: true },
  { key: 'automation.webhooks.read', module: ModuleKey.AUTOMATION, resource: 'webhooks', action: 'read' },
  { key: 'automation.jobs.read', module: ModuleKey.AUTOMATION, resource: 'jobs', action: 'read' },
  { key: 'automation.jobs.manage', module: ModuleKey.AUTOMATION, resource: 'jobs', action: 'manage', is_sensitive: true },
  { key: 'automation.settings.manage', module: ModuleKey.AUTOMATION, resource: 'settings', action: 'manage', is_sensitive: true },
  { key: 'automation.runs.manage', module: ModuleKey.AUTOMATION, resource: 'runs', action: 'manage', is_sensitive: true, description: 'Retry, cancel, reprocess events and replay runs as a test.' },
  { key: 'automation.templates.manage', module: ModuleKey.AUTOMATION, resource: 'templates', action: 'manage', description: 'Publish and unpublish organization rule templates.' },
  { key: 'automation.rules.run', module: ModuleKey.AUTOMATION, resource: 'rules', action: 'run', description: 'Run a MANUAL rule on demand ("Run now").' },
  { key: 'automation.approval_policies.manage', module: ModuleKey.AUTOMATION, resource: 'approval_policies', action: 'manage', is_sensitive: true },
  { key: 'projects.members.manage', module: ModuleKey.PROJECTS, resource: 'members', action: 'manage' },

  // --- 21 Boards (docs/features/21-boards-whiteboard-design.md §18) -----------------------------------------
  { key: 'boards.boards.read', module: ModuleKey.BOARDS, resource: 'boards', action: 'read', description: 'Open the Boards app; see boards you own, are shared on, or that are public to the organization.' },
  { key: 'boards.boards.create', module: ModuleKey.BOARDS, resource: 'boards', action: 'create', description: 'Create boards, use templates and import files (.fig, Mermaid, SVG).' },
  { key: 'boards.boards.update', module: ModuleKey.BOARDS, resource: 'boards', action: 'update', description: 'Edit boards where your board role is Editor or Owner.' },
  { key: 'boards.boards.delete', module: ModuleKey.BOARDS, resource: 'boards', action: 'delete', is_sensitive: true, description: 'Move your own boards to the trash and restore them; delete your own trashed boards permanently.' },
  { key: 'boards.boards.share', module: ModuleKey.BOARDS, resource: 'boards', action: 'share', description: 'Share boards with members, teams, branches and projects; make a board public to the organization.' },
  { key: 'boards.boards.export', module: ModuleKey.BOARDS, resource: 'boards', action: 'export', is_sensitive: true, description: 'Export and download boards, frames, .fig files and SVG.' },
  { key: 'boards.boards.manage_all', module: ModuleKey.BOARDS, resource: 'boards', action: 'manage_all', is_sensitive: true, description: 'Admin: list every board, transfer ownership, change sharing and delete any board.' },
  { key: 'boards.comments.create', module: ModuleKey.BOARDS, resource: 'comments', action: 'create', description: 'Comment and react on boards where your role is Commenter or higher.' },
  { key: 'boards.reviews.manage', module: ModuleKey.BOARDS, resource: 'reviews', action: 'manage', description: 'Request design reviews and approve or reject frames.' },
  { key: 'boards.spaces.manage', module: ModuleKey.BOARDS, resource: 'spaces', action: 'manage', description: 'Create and manage team spaces, their members and default roles.' },
  { key: 'boards.templates.manage', module: ModuleKey.BOARDS, resource: 'templates', action: 'manage', description: 'Publish and edit organization board templates.' },
  { key: 'boards.libraries.manage', module: ModuleKey.BOARDS, resource: 'libraries', action: 'manage', description: 'Publish component libraries, icon sets and fonts.' },
  { key: 'boards.ai.use', module: ModuleKey.BOARDS, resource: 'ai', action: 'use', description: 'AI generation and summaries on boards you can edit.' },
  { key: 'boards.scripts.run', module: ModuleKey.BOARDS, resource: 'scripts', action: 'run', is_sensitive: true, description: 'Run Figma Plugin API scripts on boards you can edit.' },
  { key: 'boards.settings.manage', module: ModuleKey.BOARDS, resource: 'settings', action: 'manage', description: 'Organization Boards settings (organization-wide boards, default access, checkpoint retention).' },
  { key: 'boards.analytics.read', module: ModuleKey.BOARDS, resource: 'analytics', action: 'read', description: 'Board usage analytics.' },
  // --- Trash (shared/trash): one key per app. Moving to the trash and restoring use each record type's `*.delete` key.
  { key: 'crm.trash.manage', module: ModuleKey.CRM, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole CRM trash, delete items in it permanently, empty it, and set how long CRM keeps trashed items.' },
  { key: 'proposals.trash.manage', module: ModuleKey.PROPOSALS, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Proposals trash, delete items in it permanently, empty it, and set how long Proposals keeps trashed items.' },
  { key: 'contracts.trash.manage', module: ModuleKey.CONTRACTS, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Contracts trash, delete items in it permanently, empty it, and set how long Contracts keeps trashed items.' },
  { key: 'projects.trash.manage', module: ModuleKey.PROJECTS, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Projects trash, delete items in it permanently, empty it, and set how long Projects keeps trashed items.' },
  { key: 'tasks.trash.manage', module: ModuleKey.TASKS, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Tasks trash, delete items in it permanently, empty it, and set how long Tasks keeps trashed items.' },
  { key: 'finance.billing_trash.manage', module: ModuleKey.FINANCE, resource: 'billing_trash', action: 'manage', is_sensitive: true, description: 'See the whole Billing trash, delete items in it permanently, empty it, and set how long Billing keeps trashed items.' },
  { key: 'finance.expenses_trash.manage', module: ModuleKey.INCOME_EXPENSE, resource: 'expenses_trash', action: 'manage', is_sensitive: true, description: 'See the whole Expenses trash, delete items in it permanently, empty it, and set how long Expenses keeps trashed items.' },
  { key: 'employees.trash.manage', module: ModuleKey.EMPLOYEES, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole People trash, delete items in it permanently, empty it, and set how long People keeps trashed items.' },
  { key: 'communications.trash.manage', module: ModuleKey.COMMUNICATION, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Campaigns trash, delete items in it permanently, empty it, and set how long Campaigns keeps trashed items.' },
  { key: 'support.trash.manage', module: ModuleKey.SUPPORT, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Support trash, delete items in it permanently, empty it, and set how long Support keeps trashed items.' },
  { key: 'docs.trash.manage', module: ModuleKey.BUSINESS_DOCS, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Docs trash, delete items in it permanently, empty it, and set how long Docs keeps trashed items.' },
  { key: 'documents.trash.manage', module: ModuleKey.DOCUMENTS, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Files trash, delete items in it permanently, empty it, and set how long Files keeps trashed items.' },
  { key: 'time.trash.manage', module: ModuleKey.TIME_TRACKING, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Time trash, delete items in it permanently, empty it, and set how long Time keeps trashed items.' },
  { key: 'calendar.trash.manage', module: ModuleKey.CALENDAR, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Calendar trash, delete items in it permanently, empty it, and set how long Calendar keeps trashed items.' },
  { key: 'automation.trash.manage', module: ModuleKey.AUTOMATION, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Automation trash, delete items in it permanently, empty it, and set how long Automation keeps trashed items.' },
  { key: 'boards.trash.manage', module: ModuleKey.BOARDS, resource: 'trash', action: 'manage', is_sensitive: true, description: 'See the whole Boards trash, delete items in it permanently, empty it, and set how long Boards keeps trashed items.' },
];

// --- Descriptions ------------------------------------------------------------------------------------------------
// Every permission has a short description (shown in Admin → Roles and the permission catalog; served by GET /permissions).
// An entry's own `description` wins; otherwise it is built from the action and resource below, so new keys are never
// left without one. Write an explicit description whenever the generated sentence is not precise enough.

const MODULE_LABELS: Record<ModuleKey, string> = {
  CRM: 'CRM', PROPOSALS: 'proposal', CONTRACTS: 'contract', PROJECTS: 'project', TASKS: 'task', CUSTOMER_PORTAL: 'client portal',
  FINANCE: 'billing', INCOME_EXPENSE: 'income & expense', EMPLOYEES: 'People', COMMUNICATION: 'campaign', MESSAGING: 'messaging',
  SUPPORT: 'support', NOTIFICATIONS: 'notification', BUSINESS_DOCS: 'docs', DOCUMENTS: 'file', TIME_TRACKING: 'time tracking',
  CALENDAR: 'calendar', AUTOMATION: 'automation', ADMINISTRATION: 'organization', BOARDS: 'board',
};

/** Resources whose name only makes sense with the module in front ("CRM settings", "proposal templates"). */
const GENERIC_RESOURCES = new Set(['settings', 'templates', 'reports', 'dashboards', 'analytics', 'ai', 'records', 'categories', 'types', 'approval_rules', 'bulk', 'knowledge', 'workflows', 'fields', 'statuses', 'labels', 'tags', 'activity', 'preview', 'requests', 'users', 'finance', 'retention', 'integrations', 'audit', 'defaults', 'rules', 'moderation', 'automation']);
const QUALIFIERS = new Set(['private', 'internal', 'own', 'shared', 'all', 'team']);

const ACRONYMS: Record<string, string> = { ai: 'AI', sla: 'SLA', hr: 'HR', vat: 'VAT', sso: 'SSO', api: 'API', mcp: 'MCP' };
const humanize = (s: string) => s.split('_').map((w) => ACRONYMS[w] ?? w).join(' ').trim();
const singular = (word: string) => (/ies$/.test(word) ? word.replace(/ies$/, 'y') : /(ch|sh|x|ss)es$/.test(word) ? word.replace(/es$/, '') : /s$/.test(word) && !/ss$/.test(word) ? word.slice(0, -1) : word);

/** "notes.private" → "private notes", "branches.members" → "branch members", "settings" (CRM) → "CRM settings". */
function resourcePhrase(module: ModuleKey, resource: string) {
  const parts = resource.split('.').map(humanize);
  let phrase: string;
  if (parts.length === 1) phrase = parts[0];
  else if (QUALIFIERS.has(parts[parts.length - 1])) phrase = `${parts[parts.length - 1]} ${parts.slice(0, -1).join(' ')}`;
  else phrase = [...parts.slice(0, -1).map(singular), parts[parts.length - 1]].join(' ');
  return GENERIC_RESOURCES.has(resource.split('.')[0]) ? `${MODULE_LABELS[module]} ${phrase}` : phrase;
}

const ACTION_PHRASES: Record<string, (r: string) => string> = {
  read: (r) => `View ${r}`,
  read_own: (r) => `View their own ${r}`,
  read_team: (r) => `View the ${r} of their team`,
  read_all: (r) => `View everyone's ${r}`,
  admin_read: (r) => `View all ${r} as an administrator`,
  create: (r) => `Create ${r}`,
  create_own: (r) => `Create their own ${r}`,
  create_team: (r) => `Create ${r} for their team`,
  update: (r) => `Edit ${r}`,
  update_own: (r) => `Edit their own ${r}`,
  update_team: (r) => `Edit the ${r} of their team`,
  delete: (r) => `Delete ${r} permanently`,
  delete_own: (r) => `Delete their own ${r}`,
  delete_any: (r) => `Delete anyone's ${r}`,
  archive: (r) => `Archive and restore ${r}`,
  restore: (r) => `Restore ${r}`,
  export: (r) => `Export ${r} to files`,
  import: (r) => `Import ${r} from files`,
  manage: (r) => `Manage ${r}`,
  manage_own: (r) => `Manage their own ${r}`,
  manage_shared: (r) => `Manage ${r} shared with everyone`,
  manage_members: (r) => `Add and remove members of ${r}`,
  manage_budgets: (r) => `Set and change budgets of ${r}`,
  manage_policies: (r) => `Manage ${r} policies`,
  manage_balances: (r) => `Adjust ${r} balances`,
  approve: (r) => `Approve or reject ${r}`,
  approve_discount: (r) => `Approve discounts above the member's limit on ${r}`,
  assign: (r) => `Assign ${r} to people`,
  merge: (r) => `Merge duplicate ${r}`,
  convert: (r) => `Convert ${r}`,
  convert_to_task: (r) => `Turn ${r} into tasks`,
  change_stage: (r) => `Move ${r} between pipeline stages`,
  send: (r) => `Send ${r}`,
  publish: (r) => `Publish ${r}`,
  review: (r) => `Review ${r}`,
  use: (r) => `Use ${r}`,
  invite: (r) => `Invite new ${r}`,
  offboard: (r) => `Offboard ${r} and remove their access`,
  grant: (r) => `Grant or deny individual ${r}`,
  revoke: (r) => `Revoke ${r}`,
  simulate: (r) => `Simulate what someone's ${r} allow`,
  complete: (r) => `Mark ${r} as completed`,
  reopen: (r) => `Reopen completed ${r}`,
  cancel: (r) => `Cancel ${r}`,
  void: (r) => `Void issued ${r}`,
  amend: (r) => `Amend signed ${r}`,
  renew: (r) => `Renew ${r}`,
  terminate: (r) => `Terminate ${r}`,
  sign: (r) => `Sign ${r}`,
  accept: (r) => `Accept ${r}`,
  pay: (r) => `Pay ${r}`,
  refund: (r) => `Refund ${r}`,
  record: (r) => `Record ${r}`,
  record_own: (r) => `Record their own ${r}`,
  submit_own: (r) => `Submit their own ${r}`,
  request_own: (r) => `Request ${r} for themselves`,
  upload: (r) => `Upload ${r}`,
  share: (r) => `Share ${r}`,
  reply: (r) => `Reply to ${r}`,
  close: (r) => `Close ${r}`,
  escalate: (r) => `Escalate ${r}`,
  schedule: (r) => `Schedule ${r}`,
  run: (r) => `Run ${r}`,
  retry: (r) => `Retry failed ${r}`,
  execute: (r) => `Run ${r} actions`,
  generate: (r) => `Generate content with ${r}`,
  search: (r) => `Search ${r}`,
  query: (r) => `Query ${r}`,
  decide: (r) => `Decide on ${r}`,
  participate: (r) => `Take part in ${r}`,
  configure: (r) => `Configure ${r}`,
  enable: (r) => `Turn ${r} on or off`,
  reveal: (r) => `Reveal hidden ${r}`,
  unlock: (r) => `Unlock locked ${r}`,
  start: (r) => `Start ${r}`,
  post: (r) => `Post ${r}`,
  pin: (r) => `Pin ${r}`,
  transfer_ownership: () => 'Transfer ownership of the organization to another member',
  accept_on_behalf: (r) => `Record a client's acceptance of ${r} on their behalf`,
  share_customers: (r) => `Share ${r} with clients`,
};

/** Hand-written descriptions where the generated sentence would be vague (administration and client portal keys). */
const DESCRIPTIONS: Record<string, string> = {
  'organizations.settings.manage': 'Change the organization profile, defaults, numbering and regional settings.',
  'organizations.branding.manage': 'Change the logo, colors and footer used on documents, emails and the client portal.',
  'organizations.security.manage': 'Change sign-in rules: password policy, two-step verification, sessions and allowed IPs.',
  'organizations.billing.manage': 'Manage the subscription, plan and payment method of the organization.',
  'organizations.integrations.read': 'See connected integrations, their status and usage (never their secrets).',
  'organizations.integrations.manage': 'Connect, rotate, disable and disconnect integrations and choose defaults.',
  'organizations.modules.manage': 'Turn product modules on or off for the whole organization.',
  'organizations.organization.delete': 'Remove the whole organization for every member. Its data is no longer reachable.',
  'organizations.organization.copy': 'Create a new organization from this one, copying settings, structure, roles, CRM, projects, templates, docs or automations.',
  'organizations.domains.manage': 'Add and verify email domains of the organization.',
  'organizations.sso.manage': 'Configure single sign-on (SAML / OIDC) and SCIM provisioning.',
  'organizations.api_keys.manage': 'Create, rotate and revoke API keys.',
  'organizations.service_accounts.manage': 'Create and manage service accounts for integrations and AI agents.',
  'organizations.audit.read': 'Read the audit log of everything that happened in the organization.',
  'organizations.access_reviews.read': 'See access reviews and their decisions.',
  'organizations.access_reviews.manage': 'Create, start, cancel and complete access reviews.',
  'organizations.access_reviews.decide': 'Certify or revoke the access of the people assigned to you in a review.',
  'organizations.retention.manage': 'Set data retention periods and legal holds.',
  'organizations.branches.read': 'See branches, their members and teams.',
  'organizations.branches.manage': 'Create, edit, archive and restore branches.',
  'organizations.branches.members.manage': 'Add members to branches and remove them.',
  'organizations.branches.settings.manage': 'Change the settings of a branch (timezone, currency, contact details).',
  'organizations.teams.read': 'See teams and their members.',
  'organizations.teams.manage': 'Create, edit and archive teams.',
  'organizations.teams.members.manage': 'Add members to teams and remove them.',
  'users.members.read': 'See the members of the organization and their roles.',
  'users.members.invite': 'Invite new people to the organization.',
  'users.members.manage': 'Edit members, their modules and status (suspend, reactivate).',
  'users.members.remove': 'Remove members from the organization permanently. Their access and personal settings are deleted; records they created stay.',
  'users.external_collaborators.manage': 'Invite and manage external collaborators and guests.',
  'users.sessions.read': "See members' active sign-in sessions and devices.",
  'users.sessions.revoke': "Sign members out by revoking their sessions.",
  'users.roles.read': 'See roles and the permissions they include.',
  'users.roles.manage': 'Create, edit, publish, deprecate and delete roles, and adjust system roles.',
  'users.roles.assign': 'Give roles to members and service accounts, and remove them.',
  'users.permissions.read': "See the permission catalog and anyone's effective permissions.",
  'users.permissions.grant': 'Allow or deny single permissions for a member, on top of their roles.',
  'users.delegations.manage': "Let someone act with another member's permissions for a limited time.",
  'portal.users.manage': 'Invite client portal users and change their portal roles.',
  'portal.users.read': 'See client portal users and their roles.',
  'portal.activity.read': 'See what clients did in the portal.',
  'portal.profile_changes.review': 'Approve or reject profile changes that clients request in the portal.',
  'portal.preview.use': 'Open the client portal as a specific client would see it.',
  'portal.projects.read': 'Client: see their projects and progress in the portal.',
  'portal.deliverables.approve': 'Client: approve or reject deliverables in the portal.',
  'portal.requests.create': 'Client: open support requests from the portal.',
  'portal.requests.read': "Client: see their company's support requests and replies.",
  'portal.documents.read': 'Client: see documents shared with them.',
  'portal.documents.upload': 'Client: upload documents in the portal.',
  'portal.proposals.read': 'Client: see proposals sent to them.',
  'portal.proposals.accept': 'Client: accept or decline proposals.',
  'portal.contracts.read': 'Client: see their contracts.',
  'portal.contracts.sign': 'Client: sign contracts in the portal.',
  'portal.invoices.read': 'Client: see their invoices.',
  'portal.invoices.pay': 'Client: pay invoices online.',
  'portal.subscriptions.manage': 'Client: change or cancel their subscriptions.',
  'portal.conversations.participate': 'Client: chat with your team in the portal.',
  'portal.settings.manage': 'Change what clients can see and do in the portal.',
  'contracts.signatures.send': 'Send contracts out for e-signature.',
  'contracts.signatures.cancel': 'Cancel a pending e-signature request.',
  'contracts.signatures.read': 'See e-signature requests and their status.',
};

/** `*.delete` keys whose records go to the app's trash (shared/trash/trash.constants.ts): deleting is restorable. */
const TRASH_DELETE_KEYS = new Set([
  'crm.companies.delete', 'crm.contacts.delete', 'crm.leads.delete', 'crm.deals.delete', 'proposals.proposals.delete',
  'contracts.contracts.delete', 'projects.projects.delete', 'tasks.tasks.delete', 'finance.invoices.delete',
  'finance.expenses.delete', 'finance.income.delete', 'employees.employees.delete', 'communications.campaigns.delete',
  'communications.templates.delete', 'communications.segments.delete', 'communications.recipient_lists.delete',
  'support.tickets.delete', 'support.knowledge.delete', 'automation.rules.delete',
]);

export function describePermission(p: Pick<PermissionSeed, 'key' | 'module' | 'resource' | 'action'>): string {
  if (DESCRIPTIONS[p.key]) return DESCRIPTIONS[p.key];
  if (TRASH_DELETE_KEYS.has(p.key)) {
    const r = resourcePhrase(p.module, p.resource);
    return `Move ${r} to the trash and restore them.`;
  }
  const resource = resourcePhrase(p.module, p.resource);
  const phrase = ACTION_PHRASES[p.action]?.(resource) ?? `${humanize(p.action)} ${resource}`;
  return phrase.charAt(0).toUpperCase() + phrase.slice(1) + '.';
}

export const PERMISSION_CATALOG: PermissionSeed[] = CATALOG_ENTRIES.map((p) => ({ ...p, description: p.description ?? describePermission(p) }));

/**
 * Renamed permission keys: old key → new key. The seed renames the existing row in place so grants on
 * organization-defined roles keep working. Never reuse an old key for something else.
 */
export const RENAMED_PERMISSION_KEYS: Record<string, string> = {
  'finance.stripe.manage': 'finance.payment_providers.manage',
  // 15: pages have no draft/publish step any more; the key only ever gated customer visibility.
  'docs.pages.publish': 'docs.pages.share_customers',
  // 01: the MCP call log became the general Agent & API activity log (MCP + REST).
  'organizations.mcp_calls.read': 'organizations.api_activity.read',
};

/**
 * Role templates — 01 §44, §111 (internal) and §79 (customer portal).
 * `permissions` entries may be exact keys or glob-style prefixes ending in `*`.
 */
export interface RoleTemplateSeed {
  slug: string;
  name: string;
  description: string;
  type: RoleType;
  default_scope: ScopeType;
  modules: ModuleKey[];
  permissions: string[];
}

const ALL_MODULES = Object.values(ModuleKey) as ModuleKey[];
const OPERATIONAL_MODULES: ModuleKey[] = [
  ModuleKey.CRM, ModuleKey.PROPOSALS, ModuleKey.CONTRACTS, ModuleKey.PROJECTS, ModuleKey.TASKS,
  ModuleKey.SUPPORT, ModuleKey.MESSAGING, ModuleKey.DOCUMENTS, ModuleKey.CALENDAR, ModuleKey.TIME_TRACKING,
  ModuleKey.NOTIFICATIONS, ModuleKey.BUSINESS_DOCS,
];

/** Time tracking keys for people who manage a team's time, without rate administration or unlocking approved entries. */
const TIME_TEAM_PERMISSIONS = [
  'time.entries.read_all', 'time.entries.read_team', 'time.entries.approve', 'time.entries.create_own', 'time.entries.read_own',
  'time.entries.update_own', 'time.reports.read', 'time.timesheets.submit_own', 'time.timesheets.approve',
  'time.entries.create_team', 'time.entries.update_team', 'time.entries.export',
];

export const ROLE_TEMPLATES: RoleTemplateSeed[] = [
  {
    slug: 'owner', name: 'Owner', type: RoleType.SYSTEM, default_scope: ScopeType.ORGANIZATION,
    description: 'Highest standard administrative role.',
    modules: ALL_MODULES, permissions: ['*'],
  },
  {
    slug: 'admin', name: 'Admin', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Organization administrator. Everything except billing and organization deletion.',
    modules: ALL_MODULES,
    permissions: ['*', '!organizations.billing.manage', '!organizations.organization.delete', '!users.members.transfer_ownership'],
  },
  {
    slug: 'branch-admin', name: 'Branch Admin', type: RoleType.BRANCH, default_scope: ScopeType.BRANCH,
    description: 'Manages one branch: members, teams, settings, projects.',
    modules: OPERATIONAL_MODULES,
    permissions: [
      'organizations.branches.read', 'organizations.branches.members.manage', 'organizations.branches.settings.manage',
      'organizations.teams.*', 'users.members.read', 'users.members.invite',
      'crm.*', 'projects.*', 'tasks.*', 'support.*', 'documents.documents.*', 'calendar.*', ...TIME_TEAM_PERMISSIONS, 'messaging.channels.manage',
    ],
  },
  {
    slug: 'manager', name: 'Manager', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Manages operational modules; reads finance.',
    modules: OPERATIONAL_MODULES.concat(ModuleKey.FINANCE, ModuleKey.EMPLOYEES),
    permissions: [
      'users.members.read', 'organizations.branches.read', 'organizations.teams.read',
      'crm.*', 'proposals.*', 'contracts.contracts.read', 'contracts.contracts.create', 'contracts.contracts.update',
      'projects.*', 'tasks.*', 'support.*', 'documents.documents.*', 'calendar.*', ...TIME_TEAM_PERMISSIONS,
      'finance.invoices.read', 'finance.reports.read', 'employees.employees.read', 'employees.leave.approve',
      'messaging.channels.manage', 'docs.pages.*',
    ],
  },
  {
    slug: 'project-manager', name: 'Project Manager', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Plans and runs projects: milestones, tasks, team and status reporting.',
    modules: [ModuleKey.PROJECTS, ModuleKey.TASKS, ModuleKey.TIME_TRACKING, ModuleKey.DOCUMENTS, ModuleKey.CALENDAR, ModuleKey.MESSAGING, ModuleKey.SUPPORT, ModuleKey.CRM],
    permissions: [
      'projects.projects.read', 'projects.projects.create', 'projects.projects.update', 'projects.projects.manage_members', 'projects.projects.manage_budgets',
      'tasks.*', 'time.entries.read_all', 'time.entries.approve', 'documents.documents.read', 'documents.documents.create', 'documents.documents.update', 'documents.documents.share',
      'calendar.*', 'support.tickets.read', 'crm.companies.read', 'crm.contacts.read', 'crm.deals.read', 'organizations.teams.read', 'users.members.read',
    ],
  },
  {
    slug: 'sales-manager', name: 'Sales Manager', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Owns CRM and proposals.',
    modules: [ModuleKey.CRM, ModuleKey.PROPOSALS, ModuleKey.CONTRACTS, ModuleKey.CALENDAR, ModuleKey.MESSAGING, ModuleKey.TASKS, ModuleKey.DOCUMENTS],
    permissions: ['crm.*', 'proposals.*', 'contracts.contracts.read', 'contracts.contracts.create', 'calendar.*', 'tasks.*', 'documents.documents.read', 'documents.documents.create', 'users.members.read'],
  },
  {
    slug: 'finance-manager', name: 'Finance Manager', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Owns billing and the ledger.',
    modules: [ModuleKey.FINANCE, ModuleKey.INCOME_EXPENSE, ModuleKey.CRM, ModuleKey.CONTRACTS, ModuleKey.DOCUMENTS, ModuleKey.TIME_TRACKING],
    permissions: ['finance.*', 'crm.companies.read', 'crm.contacts.read', 'crm.financials.read', 'contracts.contracts.read', 'contracts.confidential_terms.read', 'projects.finance.read', 'documents.documents.read', 'time.entries.read_all', 'organizations.billing.manage'],
  },
  {
    slug: 'accountant', name: 'Accountant', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Reads invoices, payments, expenses, VAT and reports for bookkeeping. Changes nothing.',
    modules: [ModuleKey.FINANCE, ModuleKey.INCOME_EXPENSE, ModuleKey.CRM, ModuleKey.DOCUMENTS],
    permissions: [
      'finance.invoices.read', 'finance.payments.read', 'finance.subscriptions.read', 'finance.catalog.read',
      'finance.income.read', 'finance.expenses.read', 'finance.recurring_expenses.read', 'finance.expense_claims.read', 'finance.budgets.read',
      'finance.vat.read', 'finance.profit_loss.read', 'finance.profitability.read', 'finance.reports.read', 'finance.dashboard.read',
      'crm.companies.read', 'crm.contacts.read', 'documents.documents.read',
    ],
  },
  {
    slug: 'legal', name: 'Legal', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Owns contracts: templates, clauses, review, approval, signatures, renewals and termination. Reads proposals.',
    modules: [ModuleKey.CONTRACTS, ModuleKey.PROPOSALS, ModuleKey.CRM, ModuleKey.DOCUMENTS, ModuleKey.BUSINESS_DOCS],
    permissions: [
      'contracts.*', '!contracts.contracts.delete', '!contracts.trash.manage',
      'proposals.proposals.read', 'proposals.comments.internal.read',
      'crm.companies.read', 'crm.contacts.read',
      'documents.documents.read', 'documents.documents.create', 'documents.documents.update', 'documents.legal_hold.manage',
      'docs.pages.read',
    ],
  },
  {
    slug: 'support-agent', name: 'Support Agent', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Handles support tickets and conversations.',
    modules: [ModuleKey.SUPPORT, ModuleKey.CRM, ModuleKey.TASKS, ModuleKey.MESSAGING, ModuleKey.DOCUMENTS, ModuleKey.BUSINESS_DOCS],
    permissions: ['support.tickets.*', 'support.conversations.*', 'support.knowledge.read', 'support.knowledge.create', 'support.knowledge.update', 'crm.companies.read', 'crm.contacts.read', 'tasks.tasks.read', 'tasks.tasks.create', 'tasks.comments.internal.read', 'documents.documents.read', 'docs.pages.read'],
  },
  {
    slug: 'developer', name: 'Developer', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Works on projects and tasks.',
    modules: [ModuleKey.PROJECTS, ModuleKey.TASKS, ModuleKey.TIME_TRACKING, ModuleKey.DOCUMENTS, ModuleKey.MESSAGING, ModuleKey.CALENDAR, ModuleKey.BUSINESS_DOCS],
    permissions: ['projects.projects.read', 'tasks.tasks.read', 'tasks.tasks.create', 'tasks.tasks.update', 'tasks.comments.internal.read', 'documents.documents.read', 'documents.documents.create', 'calendar.events.read', 'docs.pages.read'],
  },
  {
    slug: 'employee', name: 'Employee', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Default internal member: reads CRM, edits projects and tasks, reads support and contracts.',
    modules: [ModuleKey.CRM, ModuleKey.PROJECTS, ModuleKey.TASKS, ModuleKey.SUPPORT, ModuleKey.CONTRACTS, ModuleKey.DOCUMENTS, ModuleKey.MESSAGING, ModuleKey.CALENDAR, ModuleKey.TIME_TRACKING, ModuleKey.BUSINESS_DOCS],
    permissions: ['crm.companies.read', 'crm.contacts.read', 'projects.projects.read', 'projects.projects.update', 'tasks.tasks.read', 'tasks.tasks.create', 'tasks.tasks.update', 'tasks.comments.internal.read', 'support.tickets.read', 'contracts.contracts.read', 'documents.documents.read', 'calendar.events.read', 'docs.pages.read'],
  },
  {
    slug: 'viewer', name: 'Viewer', type: RoleType.ORGANIZATION, default_scope: ScopeType.ORGANIZATION,
    description: 'Read-only across operational modules; no finance.',
    modules: [ModuleKey.CRM, ModuleKey.PROJECTS, ModuleKey.TASKS, ModuleKey.SUPPORT, ModuleKey.CONTRACTS, ModuleKey.DOCUMENTS, ModuleKey.CALENDAR],
    permissions: ['crm.companies.read', 'crm.contacts.read', 'crm.deals.read', 'projects.projects.read', 'tasks.tasks.read', 'tasks.comments.internal.read', 'support.tickets.read', 'contracts.contracts.read', 'documents.documents.read', 'calendar.events.read'],
  },
  {
    slug: 'external-collaborator', name: 'External Collaborator', type: RoleType.ORGANIZATION, default_scope: ScopeType.RESOURCE,
    description: 'Restricted access to explicitly shared resources only.',
    modules: [ModuleKey.PROJECTS, ModuleKey.TASKS, ModuleKey.DOCUMENTS, ModuleKey.MESSAGING],
    permissions: ['projects.projects.read', 'tasks.tasks.read', 'tasks.tasks.update', 'documents.documents.read'],
  },

  // --- Customer Portal roles (01 §79) ---------------------------------------------
  {
    slug: 'customer-owner', name: 'Customer Owner', type: RoleType.CUSTOMER_PORTAL, default_scope: ScopeType.CUSTOMER,
    description: 'Full portal access for the customer, including managing portal users.',
    modules: [ModuleKey.CUSTOMER_PORTAL], permissions: ['portal.*', '!portal.profile_changes.review', '!portal.preview.use', '!portal.activity.read'],
  },
  {
    slug: 'customer-administrator', name: 'Customer Administrator', type: RoleType.CUSTOMER_PORTAL, default_scope: ScopeType.CUSTOMER,
    description: 'Manages portal users and settings; cannot sign or pay unless also granted.',
    modules: [ModuleKey.CUSTOMER_PORTAL],
    permissions: ['portal.users.manage', 'portal.settings.manage', 'portal.projects.read', 'portal.requests.read', 'portal.requests.create', 'portal.documents.read', 'portal.documents.upload', 'portal.proposals.read', 'portal.contracts.read', 'portal.invoices.read', 'portal.conversations.participate', 'portal.deliverables.approve'],
  },
  {
    slug: 'customer-manager', name: 'Customer Manager', type: RoleType.CUSTOMER_PORTAL, default_scope: ScopeType.CUSTOMER,
    description: 'Day-to-day project collaboration and approvals.',
    modules: [ModuleKey.CUSTOMER_PORTAL],
    permissions: ['portal.projects.read', 'portal.deliverables.approve', 'portal.requests.read', 'portal.requests.create', 'portal.documents.read', 'portal.documents.upload', 'portal.proposals.read', 'portal.contracts.read', 'portal.conversations.participate'],
  },
  {
    slug: 'customer-finance', name: 'Customer Finance', type: RoleType.CUSTOMER_PORTAL, default_scope: ScopeType.CUSTOMER,
    description: 'Invoices, payments and subscriptions.',
    modules: [ModuleKey.CUSTOMER_PORTAL],
    permissions: ['portal.invoices.read', 'portal.invoices.pay', 'portal.subscriptions.manage', 'portal.proposals.read', 'portal.contracts.read', 'portal.documents.read'],
  },
  {
    slug: 'customer-legal', name: 'Customer Legal', type: RoleType.CUSTOMER_PORTAL, default_scope: ScopeType.CUSTOMER,
    description: 'Reviews and signs proposals and contracts.',
    modules: [ModuleKey.CUSTOMER_PORTAL],
    permissions: ['portal.proposals.read', 'portal.proposals.accept', 'portal.contracts.read', 'portal.contracts.sign', 'portal.documents.read', 'portal.conversations.participate'],
  },
  {
    slug: 'customer-viewer', name: 'Customer Viewer', type: RoleType.CUSTOMER_PORTAL, default_scope: ScopeType.CUSTOMER,
    description: 'Read-only portal access.',
    modules: [ModuleKey.CUSTOMER_PORTAL],
    permissions: ['portal.projects.read', 'portal.requests.read', 'portal.documents.read', 'portal.proposals.read', 'portal.contracts.read', 'portal.invoices.read'],
  },
];

/**
 * Keys granted to role templates for the modules added after the first catalog (08–20).
 * Applied on top of each template's own list so the templates above stay readable.
 */
const SELF_SERVICE_PERMISSIONS = [
  'platform.help.read', 'platform.assistant.use',
  'notifications.preferences.manage_own', 'employees.directory.read', 'employees.profile.update_own',
  'employees.leave.read_own', 'employees.leave.request_own', 'employees.attendance.read_own', 'employees.attendance.record_own',
  'employees.performance.read_own', 'time.entries.create_own', 'time.entries.read_own', 'time.entries.update_own',
  'time.timesheets.submit_own', 'calendar.availability.read', 'calendar.events.create', 'calendar.events.read_own',
  'calendar.events.update_own', 'calendar.events.delete_own', 'calendar.sync.manage_own',
  'time.entries.delete_own', 'calendar.availability.manage', 'calendar.bookings.read',
  'finance.expense_claims.create_own', 'finance.expense_claims.read_own',
  'messaging.channels.read', 'messaging.messages.read', 'messaging.messages.post', 'messaging.calls.start', 'messaging.encryption.use', 'docs.pages.read',
  'docs.polls.read', 'docs.polls.create', 'docs.polls.vote',
  'messaging.messages.forward', 'messaging.messages.schedule', 'messaging.messages.self_destruct',
  'notifications.activity.read',
];

/** Day-to-day use of outbound communication, messaging and wiki, without organization-level configuration. */
const COMMUNICATIONS_OPERATIONAL = [
  'communications.messages.*', 'communications.templates.*', 'communications.campaigns.*', 'communications.segments.*',
  'communications.analytics.read', 'communications.recipient_lists.*', 'communications.consents.read', 'communications.ai.use',
];
const MESSAGING_OPERATIONAL = [
  'messaging.channels.read', 'messaging.channels.create', 'messaging.channels.manage', 'messaging.messages.read',
  'messaging.messages.post', 'messaging.messages.pin', 'messaging.channel_members.manage',
  'messaging.messages.forward', 'messaging.messages.schedule', 'messaging.messages.self_destruct',
  'messaging.calls.start', 'messaging.moderation.manage', 'messaging.templates.manage', 'messaging.analytics.read',
];
/** 21 §18 — Member template for Boards (also the base of every internal role below). */
const BOARDS_MEMBER = [
  'boards.boards.read', 'boards.boards.create', 'boards.boards.update', 'boards.boards.delete', 'boards.boards.share',
  'boards.boards.export', 'boards.comments.create', 'boards.reviews.manage', 'boards.ai.use',
];
/** 21 §18 — Manager: everything except manage_all, scripts.run and settings.manage. */
const BOARDS_MANAGER = [
  ...BOARDS_MEMBER, 'boards.spaces.manage', 'boards.templates.manage', 'boards.libraries.manage', 'boards.analytics.read',
];
/** 21 §18 — Designer-type roles add libraries, templates and scripts. */
const BOARDS_DESIGNER = [...BOARDS_MEMBER, 'boards.libraries.manage', 'boards.templates.manage', 'boards.scripts.run'];

const DOCS_OPERATIONAL = [
  'docs.pages.*', 'docs.forms.read', 'docs.forms.create', 'docs.forms.update', 'docs.forms.assign', 'docs.forms.review',
  'docs.checklists.manage', 'docs.ai.query', 'docs.analytics.read', 'docs.polls.*',
];

const ROLE_EXTRAS: Record<string, string[]> = {
  'branch-admin': [
    ...BOARDS_MANAGER, ...COMMUNICATIONS_OPERATIONAL, ...MESSAGING_OPERATIONAL, ...DOCS_OPERATIONAL, 'documents.folders.manage',
    'employees.leave.read_all', 'employees.attendance.read_all', 'employees.capacity.read',
  ],
  manager: [
    ...BOARDS_MANAGER, 'portal.users.read', 'portal.activity.read',
    ...COMMUNICATIONS_OPERATIONAL, ...MESSAGING_OPERATIONAL, ...DOCS_OPERATIONAL, 'documents.folders.manage',
    'employees.leave.read_all', 'employees.attendance.read_all', 'employees.capacity.read', 'employees.skills.read',
    'finance.dashboard.read', 'automation.rules.read', 'automation.runs.read',
    'finance.expense_claims.approve',
  ],
  'project-manager': [
    ...BOARDS_MANAGER,
    'time.entries.read_team', 'time.reports.read', 'time.timesheets.approve', 'employees.capacity.read', 'employees.skills.read',
    'time.entries.create_team', 'time.entries.update_team', 'time.entries.export',
    'docs.pages.create', 'docs.pages.update', 'documents.folders.manage', 'messaging.channels.create', 'messaging.messages.pin',
    'support.tickets.convert_to_task',
  ],
  'sales-manager': [
    ...BOARDS_MEMBER,
    ...COMMUNICATIONS_OPERATIONAL, 'docs.pages.create', 'docs.pages.update', 'messaging.channels.create', 'automation.rules.read',
  ],
  'finance-manager': [
    ...BOARDS_MEMBER,
    'time.rates.read', 'time.reports.read', 'employees.compensation.read', 'communications.messages.read',
    'time.entries.export',
    'communications.messages.create', 'communications.messages.send', 'communications.templates.read',
  ],
  'support-agent': [
    ...BOARDS_MEMBER,
    'communications.messages.read', 'communications.messages.create', 'communications.messages.send',
    'communications.templates.read', 'support.tickets.convert_to_task', 'support.ai.use', 'support.inboxes.read',
  ],
  developer: ['tasks.releases.manage', ...BOARDS_DESIGNER],
  // Read-only, often an outside firm: help and own notification settings, no staff self-service.
  accountant: ['platform.help.read', 'platform.assistant.use', 'notifications.preferences.manage_own', 'boards.boards.read', 'boards.comments.create'],
  legal: [...BOARDS_MEMBER, 'communications.messages.read', 'communications.templates.read'],
  employee: [...BOARDS_MEMBER],
  viewer: ['boards.boards.read', 'boards.comments.create', 'platform.help.read', 'platform.assistant.use', 'notifications.preferences.manage_own', 'employees.directory.read', 'calendar.availability.read', 'messaging.channels.read', 'messaging.messages.read', 'docs.pages.read', 'docs.polls.read'],
  // 21 §18 — guests reach boards only through explicit shares.
  'external-collaborator': ['platform.help.read', 'notifications.preferences.manage_own', 'boards.boards.read', 'boards.comments.create'],
};

// Roles that do not receive the standard internal self-service set.
const NO_SELF_SERVICE = new Set(['owner', 'admin', 'viewer', 'external-collaborator', 'accountant']);

for (const template of ROLE_TEMPLATES) {
  if (template.type === RoleType.CUSTOMER_PORTAL) continue;
  if (!NO_SELF_SERVICE.has(template.slug)) template.permissions.push(...SELF_SERVICE_PERMISSIONS);
  // 21 Boards is part of every internal role (access to each board still comes from its sharing).
  if (!template.modules.includes(ModuleKey.BOARDS)) template.modules.push(ModuleKey.BOARDS);
  template.permissions.push(...(ROLE_EXTRAS[template.slug] ?? []));
}

/** Expand glob-style template entries against the catalog. `*` matches everything; a `!` prefix removes matches (applied after all grants). */
export function resolvePermissionKeys(patterns: string[], catalog: PermissionSeed[]): string[] {
  const keys = new Set<string>();
  const excluded = new Set<string>();
  for (const raw of patterns) {
    const negate = raw.startsWith('!');
    const pattern = negate ? raw.slice(1) : raw;
    const target = negate ? excluded : keys;
    if (pattern === '*') {
      catalog.forEach((p) => target.add(p.key));
    } else if (pattern.endsWith('*')) {
      const prefix = pattern.slice(0, -1);
      catalog.filter((p) => p.key.startsWith(prefix)).forEach((p) => target.add(p.key));
    } else {
      target.add(pattern);
    }
  }
  excluded.forEach((k) => keys.delete(k));
  return [...keys];
}
