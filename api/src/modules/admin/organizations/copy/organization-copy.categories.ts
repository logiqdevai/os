/**
 * What "create an organization from an existing one" can copy (docs/features/01 §149). The creator picks categories;
 * each category is made of parts, and a part is copied only when the creator holds all of its read keys in the source.
 *
 * `models` are copied by OrganizationCopyEngine in dependency order across every selected part, so a record of one
 * category can point at a record of another (a project at its CRM company) when both are copied. Records that need
 * something that was not copied are skipped, and optional links to it are cleared.
 *
 * Never copied (§149): financial records, time entries, messages, tickets, files, audit history, integrations and
 * credentials. Document templates are files, so they are not copied either.
 */

export const COPY_CATEGORY_KEYS = ['settings', 'structure', 'roles', 'members', 'crm', 'projects', 'templates', 'docs', 'automation'] as const;
export type CopyCategoryKey = (typeof COPY_CATEGORY_KEYS)[number];

export interface CopyModel {
    model: string;
    /** Plural label for the summary, e.g. "Companies". */
    label: string;
}

export interface CopyPart {
    key: string;
    /** Read keys the creator needs in the source organization (all of them). */
    permissions: string[];
    models: CopyModel[];
}

export interface CopyCategory {
    key: CopyCategoryKey;
    label: string;
    parts: CopyPart[];
}

export const COPY_CATEGORIES: CopyCategory[] = [
    {
        key: 'settings',
        label: 'Settings and branding',
        parts: [{
            key: 'settings',
            permissions: ['organizations.settings.manage'],
            // The organization profile, defaults, branding and logos are copied by OrganizationCopyService itself.
            models: [
                { model: 'OrganizationModule', label: 'Module settings' },
                { model: 'OrganizationSecurityPolicy', label: 'Security policy' },
                { model: 'OrganizationRetentionPolicy', label: 'Retention rules' },
                { model: 'NumberSequence', label: 'Numbering formats' },
                { model: 'CustomFieldGroup', label: 'Custom field groups' },
                { model: 'CustomFieldDefinition', label: 'Custom fields' },
                { model: 'Tag', label: 'Tags' },
                { model: 'CustomerPortalSettings', label: 'Client portal settings' },
                { model: 'EmployeeHrSettings', label: 'People settings' },
                { model: 'CommSettings', label: 'Communication settings' },
                { model: 'MessagingSettings', label: 'Messaging settings' },
                { model: 'SupportSettings', label: 'Support settings' },
                { model: 'NotificationOrgSettings', label: 'Notification settings' },
                { model: 'NotificationOrgDefault', label: 'Notification defaults' },
                { model: 'DocumentSettings', label: 'Document settings' },
                { model: 'TimeTrackingSettings', label: 'Time tracking settings' },
                { model: 'AutomationSettings', label: 'Automation settings' },
                { model: 'BoardSettings', label: 'Boards settings' },
            ],
        }],
    },
    {
        key: 'structure',
        label: 'Branches, departments and teams',
        parts: [{
            key: 'structure',
            permissions: ['organizations.branches.read', 'organizations.teams.read'],
            models: [
                { model: 'Branch', label: 'Branches' },
                { model: 'BranchHoliday', label: 'Branch holidays' },
                { model: 'Team', label: 'Teams and departments' },
            ],
        }],
    },
    {
        key: 'roles',
        label: 'Roles and permissions',
        parts: [{
            key: 'roles',
            permissions: ['users.roles.read'],
            models: [
                { model: 'Role', label: 'Custom roles' },
                { model: 'RolePermission', label: 'Role permissions' },
                { model: 'RoleTemplateOverride', label: 'Customized system roles' },
                { model: 'RoleTemplateOverridePermission', label: 'Customized role permissions' },
            ],
        }],
    },
    {
        key: 'members',
        label: 'Members',
        // Members are invited again (OrganizationCopyService), with their role when it exists in the new organization.
        parts: [{ key: 'members', permissions: ['users.members.read'], models: [] }],
    },
    {
        key: 'crm',
        label: 'CRM',
        parts: [{
            key: 'crm',
            permissions: ['crm.companies.read', 'crm.contacts.read'],
            models: [
                { model: 'CrmLeadSource', label: 'Lead sources' },
                { model: 'CrmLeadStatus', label: 'Lead statuses' },
                { model: 'CrmLifecycleStage', label: 'Lifecycle stages' },
                { model: 'CrmLossReason', label: 'Loss reasons' },
                { model: 'CrmPipeline', label: 'Pipelines' },
                { model: 'CrmPipelineStage', label: 'Pipeline stages' },
                { model: 'CrmCompany', label: 'Companies' },
                { model: 'CrmCompanyBranch', label: 'Company branch links' },
                { model: 'CrmContact', label: 'Contacts' },
            ],
        }],
    },
    {
        key: 'projects',
        label: 'Projects and tasks',
        parts: [
            {
                key: 'projects',
                permissions: ['projects.projects.read'],
                models: [
                    { model: 'ProjectType', label: 'Project types' },
                    { model: 'ProjectStatus', label: 'Project statuses' },
                    { model: 'ProjectTemplate', label: 'Project templates' },
                    { model: 'ProjectTemplateVersion', label: 'Project template versions' },
                    { model: 'Project', label: 'Projects' },
                    { model: 'ProjectBranch', label: 'Project branches' },
                    { model: 'ProjectObjective', label: 'Objectives' },
                    { model: 'ProjectWorkstream', label: 'Workstreams' },
                    { model: 'ProjectMilestone', label: 'Milestones' },
                    { model: 'ProjectDeliverable', label: 'Deliverables' },
                    { model: 'ProjectAcceptanceCriterion', label: 'Acceptance criteria' },
                    { model: 'ProjectDependency', label: 'Project dependencies' },
                    { model: 'ProjectRisk', label: 'Risks' },
                    { model: 'ProjectChecklist', label: 'Project checklists' },
                    { model: 'ProjectChecklistItem', label: 'Project checklist items' },
                    { model: 'ProjectRelation', label: 'Related projects' },
                ],
            },
            {
                key: 'tasks',
                permissions: ['tasks.tasks.read'],
                models: [
                    { model: 'TaskStatus', label: 'Task statuses' },
                    { model: 'TaskType', label: 'Task types' },
                    { model: 'TaskLabel', label: 'Task labels' },
                    { model: 'Cycle', label: 'Cycles' },
                    { model: 'Task', label: 'Tasks' },
                    { model: 'TaskLabelAssignment', label: 'Task labels applied' },
                    { model: 'TaskDependency', label: 'Task dependencies' },
                    { model: 'TaskChecklistItem', label: 'Task checklist items' },
                ],
            },
        ],
    },
    {
        key: 'templates',
        label: 'Templates',
        parts: [
            {
                key: 'proposal_templates',
                permissions: ['proposals.templates.manage'],
                models: [
                    { model: 'ProposalTemplate', label: 'Proposal templates' },
                    { model: 'ProposalTemplateVersion', label: 'Proposal template versions' },
                ],
            },
            {
                key: 'contract_templates',
                permissions: ['contracts.templates.manage'],
                models: [
                    { model: 'ContractType', label: 'Contract types' },
                    { model: 'ContractTemplate', label: 'Contract templates' },
                    { model: 'ContractTemplateVersion', label: 'Contract template versions' },
                    { model: 'ContractClause', label: 'Clauses' },
                    { model: 'ContractClauseVersion', label: 'Clause versions' },
                ],
            },
            {
                key: 'project_templates',
                permissions: ['projects.settings.manage'],
                models: [
                    { model: 'ProjectType', label: 'Project types' },
                    { model: 'ProjectTemplate', label: 'Project templates' },
                    { model: 'ProjectTemplateVersion', label: 'Project template versions' },
                    { model: 'FolderTemplate', label: 'Folder templates' },
                ],
            },
            {
                key: 'notification_templates',
                permissions: ['notifications.templates.manage'],
                models: [
                    { model: 'NotificationTemplate', label: 'Notification templates' },
                    { model: 'NotificationTemplateVersion', label: 'Notification template versions' },
                ],
            },
            {
                key: 'email_templates',
                permissions: ['communications.templates.read'],
                models: [
                    { model: 'CommTemplate', label: 'Email templates' },
                    { model: 'CommTemplateVersion', label: 'Email template versions' },
                    { model: 'CommTemplateTranslation', label: 'Email template translations' },
                ],
            },
        ],
    },
    {
        key: 'docs',
        label: 'Docs and knowledge pages',
        parts: [
            {
                key: 'docs',
                permissions: ['docs.pages.read'],
                models: [
                    { model: 'WikiSpace', label: 'Spaces' },
                    { model: 'WikiPageTemplate', label: 'Page templates' },
                    { model: 'WikiPage', label: 'Pages' },
                    { model: 'WikiChecklist', label: 'Checklists' },
                    { model: 'WikiChecklistItem', label: 'Checklist items' },
                ],
            },
            {
                key: 'knowledge',
                permissions: ['support.knowledge.read'],
                models: [
                    { model: 'KnowledgeCategory', label: 'Knowledge categories' },
                    { model: 'KnowledgeArticle', label: 'Knowledge articles' },
                    { model: 'KnowledgeArticleVersion', label: 'Knowledge article versions' },
                ],
            },
        ],
    },
    {
        key: 'automation',
        label: 'Automation rules',
        parts: [{
            key: 'automation',
            permissions: ['automation.rules.read'],
            models: [
                { model: 'AutomationRuleTemplate', label: 'Automation templates' },
                { model: 'AutomationRule', label: 'Automation rules (turned off)' },
                { model: 'AutomationRuleVersion', label: 'Automation rule versions' },
            ],
        }],
    },
];

/** The parts of a category the holder of `can` may copy. */
export const allowedParts = (category: CopyCategory, can: (key: string) => boolean) => category.parts.filter((p) => p.permissions.every(can));

/** Categories with at least one part the holder of `can` may copy. */
export const allowedCategories = (can: (key: string) => boolean): CopyCategoryKey[] =>
    COPY_CATEGORIES.filter((c) => allowedParts(c, can).length > 0).map((c) => c.key);
