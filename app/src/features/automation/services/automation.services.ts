import { ApiRoutes } from "@/config/api/routes";
import type {
    AgentsOverview, BlockLibrary, LookupOption, NodeTestResult, RecordWorkflow, ToolBlockDetail, ApprovalPolicy, ApprovalPolicyDto, ApprovalRow, DateTriggerPreview, ScopeOptions, UpdateInboundWebhookDto, AutomationOverview, AutomationSettings, AutomationUsage, CreateInboundWebhookDto, CreateJobDto, CreateOutboundWebhookDto, InboundWebhook, JobHandler, JobRun, OutboundWebhook, PlatformEventDetail, PlatformEventRow, Rule, RuleDefinitionFields, RuleListItem, RuleTemplate, RuleVersion, RunDetail, RunListItem, RunMode, ScheduledJob, TriggerEntry, UpdateAutomationSettingsDto, WebhookDelivery, WebhookDeliveryDetail,
} from "../interfaces/automation.interfaces";
import type { Paginated } from "@/interfaces/pagination/pagination.interface";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";
import { apiGet, apiPost, apiPatch, apiDelete } from "@/config/api/request";

const R = () => ApiRoutes.automation;
// Catalog, overview, settings
export const getOverview = () => apiGet<AutomationOverview>(R().overview);
export const getUsage = (days: number) => apiGet<AutomationUsage>(R().usage, { days });
export const getTriggers = () => apiGet<TriggerEntry[]>(R().triggers);
export const getBlocks = () => apiGet<BlockLibrary>(R().blocks);
export const getToolBlock = (name: string) => apiGet<ToolBlockDetail>(R().toolBlock(name));
export const lookupRecords = (kind: string, search?: string) => apiGet<{ data: LookupOption[] }>(R().lookup, { kind, search: search || undefined });
export const getTemplates = (params: UnknownRecord = {}) => apiGet<RuleTemplate[]>(R().templates, params);
export const getSettings = () => apiGet<AutomationSettings>(R().settings);
export const updateSettings = (dto: UpdateAutomationSettingsDto) => apiPatch<AutomationSettings>(R().settings, dto);

// Rules
export const getRules = (params: UnknownRecord) => apiGet<Paginated<RuleListItem>>(R().rules.list, params);
export const getRule = (id: string) => apiGet<Rule>(R().rules.detail(id));
export const createRule = (dto: Partial<RuleDefinitionFields>) => apiPost<Rule>(R().rules.list, dto);
export const updateRule = ({ id, ...dto }: Partial<RuleDefinitionFields> & { id: string }) => apiPatch<Rule>(R().rules.detail(id), dto);
export const discardDraft = (id: string) => apiPost<Rule>(R().rules.discardDraft(id));
export const publishRule = ({ id, change_summary }: { id: string; change_summary?: string }) => apiPost<Rule>(R().rules.publish(id), { change_summary });
export const setRuleEnabled = ({ id, enabled }: { id: string; enabled: boolean }) => apiPost<Rule>(enabled ? R().rules.enable(id) : R().rules.disable(id));
export const duplicateRule = (id: string) => apiPost<Rule>(R().rules.duplicate(id));
export const archiveRule = (id: string) => apiPost<Rule>(R().rules.archive(id));
export const restoreRule = (id: string) => apiPost<Rule>(R().rules.restore(id));
export const deleteRule = (id: string) => apiDelete<{ success: boolean }>(R().rules.detail(id));
export const getRuleVersions = (id: string) => apiGet<RuleVersion[]>(R().rules.versions(id));
export const restoreRuleVersion = ({ id, version }: { id: string; version: number }) => apiPost<Rule>(R().rules.restoreVersion(id, version));
export const exportRule = (id: string) => apiGet<Record<string, unknown>>(R().rules.export(id));
export const importRule = (rule: Record<string, unknown>) => apiPost<Rule>(R().rules.import, { rule });
export const runRule = ({ id, payload }: { id: string; payload?: Record<string, unknown> }) => apiPost<RunListItem>(R().rules.run(id), { payload });
export const previewDateTrigger = (dto: { trigger_key: string; trigger_config?: Record<string, unknown> | null }) => apiPost<DateTriggerPreview>(R().rules.datePreview, dto);
export const testNode = ({ id, nodeId, ...body }: { id: string; nodeId: string; payload?: Record<string, unknown>; item?: unknown; execute?: boolean }) => apiPost<NodeTestResult>(R().rules.testNode(id, nodeId), body);
export const getRecordWorkflows = (entity_type: string) => apiGet<RecordWorkflow[]>(R().rules.forRecord, { entity_type });
export const runForRecord = ({ id, entity_type, entity_id }: { id: string; entity_type: string; entity_id: string }) => apiPost<RunListItem>(R().rules.runForRecord(id), { entity_type, entity_id });
export const testRule = ({ id, mode, payload }: { id: string; mode: RunMode; payload?: Record<string, unknown> }) => apiPost<RunListItem>(R().rules.test(id), { mode, payload });

// Runs, approvals, events
export const getRuns = (params: UnknownRecord) => apiGet<Paginated<RunListItem>>(R().runs.list, params);
export const getRun = (id: string) => apiGet<RunDetail>(R().runs.detail(id));
export const retryRun = (id: string) => apiPost<{ id: string }>(R().runs.retry(id));
export const cancelRun = (id: string) => apiPost<{ id: string }>(R().runs.cancel(id));
export const getApprovals = (params: UnknownRecord) => apiGet<Paginated<ApprovalRow>>(R().approvals.list, params);
export const decideApproval = ({ id, decision, comment }: { id: string; decision: "APPROVED" | "REJECTED"; comment?: string }) => apiPost(R().approvals.decide(id), { decision, comment });
export const getEvents = (params: UnknownRecord) => apiGet<Paginated<PlatformEventRow>>(R().events.list, params);
export const getEvent = (id: string) => apiGet<PlatformEventDetail>(R().events.detail(id));
export const reprocessEvent = (id: string) => apiPost<{ runs_started: number }>(R().events.reprocess(id));

// Webhooks
export const getOutboundWebhooks = (params: UnknownRecord) => apiGet<Paginated<OutboundWebhook>>(R().webhooks.outbound, params);
export const getOutboundWebhook = (id: string) => apiGet<OutboundWebhook>(R().webhooks.outboundDetail(id));
export const createOutboundWebhook = (dto: CreateOutboundWebhookDto) => apiPost<OutboundWebhook>(R().webhooks.outbound, dto);
export const updateOutboundWebhook = ({ id, ...dto }: Partial<CreateOutboundWebhookDto> & { id: string }) => apiPatch<OutboundWebhook>(R().webhooks.outboundDetail(id), dto);
export const deleteOutboundWebhook = (id: string) => apiDelete(R().webhooks.outboundDetail(id));
export const outboundAction = ({ id, action }: { id: string; action: "pause" | "resume" | "rotate-secret" | "test" }) => apiPost<{ secret?: string; status?: string; response_status_code?: number | null; error_message?: string | null }>(R().webhooks.outboundAction(id, action));
export const getDeliveries = (params: UnknownRecord) => apiGet<Paginated<WebhookDelivery>>(R().webhooks.deliveries, params);
export const getDelivery = (id: string) => apiGet<WebhookDeliveryDetail>(R().webhooks.delivery(id));
export const retryDelivery = (id: string) => apiPost<WebhookDelivery>(R().webhooks.retryDelivery(id));
export const getInboundWebhooks = () => apiGet<InboundWebhook[]>(R().webhooks.inbound);
export const createInboundWebhook = (dto: CreateInboundWebhookDto) => apiPost<InboundWebhook>(R().webhooks.inbound, dto);
export const updateInboundWebhook = ({ id, ...dto }: UpdateInboundWebhookDto & { id: string }) => apiPatch<InboundWebhook>(R().webhooks.inboundDetail(id), dto);
export const inboundAction = ({ id, action }: { id: string; action: "rotate-secret" | "revoke" }) => apiPost<InboundWebhook>(R().webhooks.inboundAction(id, action));

// Jobs
export const getJobs = (params: UnknownRecord) => apiGet<Paginated<ScheduledJob>>(R().jobs.list, params);
export const getJob = (id: string) => apiGet<ScheduledJob>(R().jobs.detail(id));
export const getJobRuns = (id: string, params: UnknownRecord) => apiGet<Paginated<JobRun>>(R().jobs.runs(id), params);
export const getJobHandlers = () => apiGet<JobHandler[]>(R().jobs.handlers);
export const createJob = (dto: CreateJobDto) => apiPost<ScheduledJob>(R().jobs.list, dto);
export const updateJob = ({ id, ...dto }: Partial<CreateJobDto> & { id: string }) => apiPatch<ScheduledJob>(R().jobs.detail(id), dto);
export const deleteJob = (id: string) => apiDelete(R().jobs.detail(id));
export const jobAction = ({ id, action }: { id: string; action: "pause" | "resume" | "run-now" }) => apiPost<ScheduledJob>(R().jobs.action(id, action));
export const previewSchedule = (dto: { kind: string; cron_expression?: string; interval_seconds?: number; timezone?: string }) => apiPost<{ next_runs: string[] }>(R().jobs.preview, dto);

// Approval policies, scope pickers
export const getApprovalPolicies = (params: UnknownRecord) => apiGet<Paginated<ApprovalPolicy>>(R().approvalPolicies.list, params);
export const getApprovalPolicy = (id: string) => apiGet<ApprovalPolicy>(R().approvalPolicies.detail(id));
export const createApprovalPolicy = (dto: ApprovalPolicyDto) => apiPost<ApprovalPolicy>(R().approvalPolicies.list, dto);
export const updateApprovalPolicy = ({ id, ...dto }: Partial<ApprovalPolicyDto> & { id: string }) => apiPatch<ApprovalPolicy>(R().approvalPolicies.detail(id), dto);
export const setApprovalPolicyArchived = ({ id, archived }: { id: string; archived: boolean }) => apiPost<ApprovalPolicy>(R().approvalPolicies.action(id, archived ? "archive" : "restore"));
export const getScopeOptions = (search?: string) => apiGet<ScopeOptions>(R().scopeOptions, search ? { search } : undefined);
export const getAgentsOverview = (days: number) => apiGet<AgentsOverview>(R().agents, { days });
