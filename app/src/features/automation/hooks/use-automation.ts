import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { patchEntity, removeEntity, useEntityRemove, useOptimisticMutation } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/automation.services";
import type { ApprovalDecision, InboundWebhookStatus, JobStatus, OutboundWebhookStatus, Rule, RunDetail, RunStatus } from "../interfaces/automation.interfaces";
import type { UnknownRecord } from "@/interfaces/api/unknown-record.interface";

const KEY = ["automation"] as const;
/**
 * Automation configuration (trigger / action / job-handler catalogs, templates, settings, scope options): a separate
 * root, so rule / run / webhook writes under KEY (including the builder's autosave) do not refetch it.
 */
const CONFIG = ["automation-config"] as const;
/** Runs in these states change on their own (worker), so detail views poll them. */
const LIVE_STATUSES: RunStatus[] = ["PENDING", "RUNNING", "WAITING", "AWAITING_APPROVAL", "RETRY_SCHEDULED"];

/**
 * Mutation that refreshes every automation query when it settles. No success toast (the screen shows the result);
 * a failure is toasted once by the global MutationCache with `failure` as the title (`null`: the caller shows it inline).
 */
function mutation<TVars, TData>(fn: (v: TVars) => Promise<TData>, failure: string | null) {
    return () => {
        const qc = useQueryClient();
        return useMutation({ mutationFn: fn, meta: failure ? { errorTitle: failure } : { errorToast: false }, onSettled: () => qc.invalidateQueries({ queryKey: KEY }) });
    };
}
const RULES_KEY = [...KEY, "rules"] as const;

export const useAutomationOverview = () => useQuery({ queryKey: [...KEY, "overview"], queryFn: service.getOverview });
export const useAutomationUsage = (days: number, enabled = true) => useQuery({ queryKey: [...KEY, "usage", days], queryFn: () => service.getUsage(days), enabled });
export const useTriggerCatalog = () => useQuery({ queryKey: [...CONFIG, "triggers"], queryFn: service.getTriggers, staleTime: STALE.config });
export const useBlockLibrary = () => useQuery({ queryKey: [...CONFIG, "blocks"], queryFn: service.getBlocks, staleTime: STALE.config });
export const useToolBlock = (name: string | null) => useQuery({ queryKey: [...CONFIG, "tool-block", name], queryFn: () => service.getToolBlock(name as string), enabled: !!name, staleTime: STALE.config });
export const useLookup = (kind: string | undefined, search: string, enabled = true) =>
    useQuery({ queryKey: [...KEY, "lookup", kind, search], queryFn: () => service.lookupRecords(kind as string, search), enabled: !!kind && enabled, staleTime: 30_000 });
/** "Test step" in the builder: failures are shown on the block, not toasted. */
export const useTestNode = () => useMutation({ mutationFn: service.testNode, meta: { errorToast: false } });
export const useRecordWorkflows = (entityType: string, enabled = true) =>
    useQuery({ queryKey: [...KEY, "for-record", entityType], queryFn: () => service.getRecordWorkflows(entityType), enabled, staleTime: 60_000 });
export const useRunForRecord = () => useMutation({ mutationFn: service.runForRecord, meta: { errorTitle: "Could not start the workflow" } });
export const useRuleTemplates = (params: UnknownRecord = {}) => useQuery({ queryKey: [...CONFIG, "templates", params], queryFn: () => service.getTemplates(params), staleTime: STALE.config });
export const useAutomationSettings = () => useQuery({ queryKey: [...CONFIG, "settings"], queryFn: service.getSettings, staleTime: STALE.config });
/** Autosaved settings form (failures inline): the response is the new settings; usage / overview refresh. */
export const useUpdateAutomationSettings = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.updateSettings,
        meta: { errorToast: false },
        onSuccess: (settings) => qc.setQueryData([...CONFIG, "settings"], settings),
        onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
    });
};

export const useRules = (params: UnknownRecord) => useQuery({ queryKey: [...KEY, "rules", params], queryFn: () => service.getRules(params), placeholderData: keepPreviousData });
export const useRule = (id: string | undefined) => useQuery({ queryKey: [...KEY, "rule", id], queryFn: () => service.getRule(id as string), enabled: !!id });
export const useRuleVersions = (id: string | undefined, enabled = true) => useQuery({ queryKey: [...KEY, "rule", id, "versions"], queryFn: () => service.getRuleVersions(id as string), enabled: !!id && enabled });
export const useCreateRule = mutation(service.createRule, "Could not create the workflow");
/** Builder autosave (failures inline): the saved rule is written into its cache instead of refetching it; lists refresh. */
export const useUpdateRule = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.updateRule,
        meta: { errorToast: false },
        onSuccess: (saved: Rule, { id }) => qc.setQueryData([...KEY, "rule", id], saved),
        onSettled: (_d, error, { id }) => qc.invalidateQueries({ queryKey: KEY, predicate: (q) => !!error || !(q.queryKey[1] === "rule" && q.queryKey[2] === id && q.queryKey.length === 3) }),
    });
};
export const useDiscardDraft = mutation(service.discardDraft, "Could not discard the draft");
export const usePublishRule = mutation(service.publishRule, "Could not publish");
/** The switch flips at once everywhere the workflow is shown; rolled back if the API refuses (e.g. not published yet). */
export const useSetRuleEnabled = () =>
    useOptimisticMutation({
        roots: [KEY],
        mutationFn: service.setRuleEnabled,
        apply: (qc, { id, enabled }: { id: string; enabled: boolean }) => patchEntity(qc, KEY, id, { enabled }),
        meta: { errorTitle: "Could not change the workflow" },
    });
export const useDuplicateRule = mutation(service.duplicateRule, "Could not duplicate");
/** Archived workflows leave the lists at once (the detail shows "Archived"). */
export const useArchiveRule = () =>
    useOptimisticMutation({
        roots: [KEY],
        mutationFn: service.archiveRule,
        apply: (qc, id: string) => {
            removeEntity(qc, RULES_KEY, id);
            patchEntity(qc, [...KEY, "rule", id], id, { status: "ARCHIVED", enabled: false });
        },
        meta: { errorTitle: "Could not archive" },
    });
export const useRestoreRule = mutation(service.restoreRule, "Could not restore");
export const useDeleteRule = () => useEntityRemove({ root: RULES_KEY, mutationFn: service.deleteRule, alsoInvalidate: [KEY], meta: { errorTitle: "Could not delete" } });
export const useRestoreRuleVersion = mutation(service.restoreRuleVersion, "Could not restore the version");
export const useImportRule = mutation(service.importRule, "Could not import the workflow");
export const useRunRule = mutation(service.runRule, "Could not run");
export const useTestRule = mutation(service.testRule, "Could not start the test");

export const useRuns = (params: UnknownRecord, options: { enabled?: boolean } = {}) =>
    useQuery({ queryKey: [...KEY, "runs", params], queryFn: () => service.getRuns(params), placeholderData: keepPreviousData, enabled: options.enabled ?? true });
export const useRun = (id: string | undefined) =>
    useQuery({
        queryKey: [...KEY, "run", id],
        queryFn: () => service.getRun(id as string),
        enabled: !!id,
        refetchInterval: (q) => (q.state.data && LIVE_STATUSES.includes(q.state.data.status) ? 3000 : false),
    });
export const useRetryRun = mutation(service.retryRun, "Could not retry the run");
export const useCancelRun = mutation(service.cancelRun, "Could not cancel the run");
export const useApprovals = (params: UnknownRecord) => useQuery({ queryKey: [...KEY, "approvals", params], queryFn: () => service.getApprovals(params), placeholderData: keepPreviousData });
type DecideVars = { id: string; decision: "APPROVED" | "REJECTED"; comment?: string };
/** The decision shows at once (list row and run detail); rolled back if the API refuses (expired, already decided…). */
export const useDecideApproval = () =>
    useOptimisticMutation({
        roots: [KEY],
        mutationFn: (v: DecideVars) => service.decideApproval(v),
        apply: (qc, { id, decision, comment }: DecideVars) => {
            const patch = { decision: decision as ApprovalDecision, decided_at: new Date().toISOString(), ...(comment ? { comment } : {}) };
            patchEntity(qc, [...KEY, "approvals"], id, { ...patch, can_decide: false });
            // Run detail: the approval sits on its step.
            qc.setQueriesData<RunDetail>({ queryKey: [...KEY, "run"] }, (run) =>
                run?.steps ? { ...run, steps: run.steps.map((st) => (st.approval?.id === id ? { ...st, approval: { ...st.approval, ...patch } } : st)) } : run,
            );
        },
        meta: { errorTitle: "Could not decide" },
    });
export const useAutomationEvents = (params: UnknownRecord) => useQuery({ queryKey: [...KEY, "events", params], queryFn: () => service.getEvents(params), placeholderData: keepPreviousData });
export const useAutomationEvent = (id: string | null) => useQuery({ queryKey: [...KEY, "event", id], queryFn: () => service.getEvent(id as string), enabled: !!id });
export const useReprocessEvent = mutation(service.reprocessEvent, "Could not reprocess");

export const useOutboundWebhooks = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "outbound", params], queryFn: () => service.getOutboundWebhooks(params), enabled });
export const useOutboundWebhook = (id: string | undefined) => useQuery({ queryKey: [...KEY, "outbound", "detail", id], queryFn: () => service.getOutboundWebhook(id as string), enabled: !!id });
export const useCreateOutboundWebhook = mutation(service.createOutboundWebhook, "Could not create the endpoint");
export const useUpdateOutboundWebhook = mutation(service.updateOutboundWebhook, "Could not save the endpoint");
export const useDeleteOutboundWebhook = () => useEntityRemove({ root: [...KEY, "outbound"], mutationFn: service.deleteOutboundWebhook, alsoInvalidate: [KEY], meta: { errorTitle: "Could not delete" } });
type OutboundActionVars = Parameters<typeof service.outboundAction>[0];
/** Pause / resume flip the status at once; rotate-secret and test are outward and wait for the API (their result is shown). */
export const useOutboundAction = () =>
    useOptimisticMutation({
        roots: [KEY],
        mutationFn: service.outboundAction,
        apply: (qc, { id, action }: OutboundActionVars) => {
            if (action === "pause" || action === "resume") patchEntity(qc, KEY, id, { status: (action === "pause" ? "PAUSED" : "ACTIVE") as OutboundWebhookStatus });
        },
        meta: { errorTitle: "Could not update the endpoint" },
    });
export const useDeliveries = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "deliveries", params], queryFn: () => service.getDeliveries(params), placeholderData: keepPreviousData, enabled });
export const useDelivery = (id: string | null) => useQuery({ queryKey: [...KEY, "delivery", id], queryFn: () => service.getDelivery(id as string), enabled: !!id });
export const useRetryDelivery = mutation(service.retryDelivery, "Could not retry");
export const useInboundWebhooks = (enabled = true) => useQuery({ queryKey: [...KEY, "inbound"], queryFn: service.getInboundWebhooks, enabled });
export const useCreateInboundWebhook = mutation(service.createInboundWebhook, "Could not create the endpoint");
export const useUpdateInboundWebhook = mutation(service.updateInboundWebhook, null);
type InboundActionVars = Parameters<typeof service.inboundAction>[0];
/** Revoke shows at once; rotate-secret waits for the new secret. */
export const useInboundAction = () =>
    useOptimisticMutation({
        roots: [KEY],
        mutationFn: service.inboundAction,
        apply: (qc, { id, action }: InboundActionVars) => {
            if (action === "revoke") patchEntity(qc, KEY, id, { status: "REVOKED" as InboundWebhookStatus });
        },
        meta: { errorTitle: "Could not update the endpoint" },
    });

export const useJobs = (params: UnknownRecord) => useQuery({ queryKey: [...KEY, "jobs", params], queryFn: () => service.getJobs(params), placeholderData: keepPreviousData });
export const useJob = (id: string | undefined) => useQuery({ queryKey: [...KEY, "job", id], queryFn: () => service.getJob(id as string), enabled: !!id });
export const useJobRuns = (id: string | undefined, params: UnknownRecord) => useQuery({ queryKey: [...KEY, "job", id, "runs", params], queryFn: () => service.getJobRuns(id as string, params), enabled: !!id, placeholderData: keepPreviousData });
export const useJobHandlers = () => useQuery({ queryKey: [...CONFIG, "job-handlers"], queryFn: service.getJobHandlers, staleTime: STALE.config });
export const useCreateJob = mutation(service.createJob, "Could not create the job");
export const useUpdateJob = mutation(service.updateJob, "Could not update the job");
export const useDeleteJob = () => useEntityRemove({ root: [...KEY, "jobs"], mutationFn: service.deleteJob, alsoInvalidate: [KEY], meta: { errorTitle: "Could not delete" } });
type JobActionVars = Parameters<typeof service.jobAction>[0];
/** Pause / resume flip the status at once; "Run now" is outward and waits for the API. */
export const useJobAction = () =>
    useOptimisticMutation({
        roots: [KEY],
        mutationFn: service.jobAction,
        apply: (qc, { id, action }: JobActionVars) => {
            if (action === "pause" || action === "resume") patchEntity(qc, KEY, id, { status: (action === "pause" ? "PAUSED" : "ACTIVE") as JobStatus });
        },
        meta: { errorTitle: "Could not update the job" },
    });
export const usePreviewDateTrigger = () => useMutation({ mutationFn: service.previewDateTrigger, meta: { errorTitle: "Preview failed" } });
export const usePreviewSchedule = () => useMutation({ mutationFn: service.previewSchedule, meta: { errorTitle: "Invalid schedule" } });

export const useApprovalPolicies = (params: UnknownRecord, enabled = true) => useQuery({ queryKey: [...KEY, "approval-policies", params], queryFn: () => service.getApprovalPolicies(params), placeholderData: keepPreviousData, enabled });
export const useApprovalPolicy = (id: string | null) => useQuery({ queryKey: [...KEY, "approval-policy", id], queryFn: () => service.getApprovalPolicy(id as string), enabled: !!id });
export const useCreateApprovalPolicy = mutation(service.createApprovalPolicy, "Could not create the policy");
export const useUpdateApprovalPolicy = mutation(service.updateApprovalPolicy, null);
/** Archive / restore: the policy leaves the current list (active or archived) at once; the detail gets archived_at. */
export const useSetApprovalPolicyArchived = () =>
    useOptimisticMutation({
        roots: [KEY],
        mutationFn: service.setApprovalPolicyArchived,
        apply: (qc, { id, archived }: { id: string; archived: boolean }) => {
            removeEntity(qc, [...KEY, "approval-policies"], id);
            patchEntity(qc, [...KEY, "approval-policy", id], id, { archived_at: archived ? new Date().toISOString() : null });
        },
        meta: { errorTitle: "Could not update the policy" },
    });
export const useScopeOptions = (search = "", enabled = true) => useQuery({ queryKey: [...CONFIG, "scope-options", search], queryFn: () => service.getScopeOptions(search), staleTime: STALE.options, placeholderData: keepPreviousData, enabled });
export const useAgentsOverview = (days: number) => useQuery({ queryKey: [...KEY, "agents", days], queryFn: () => service.getAgentsOverview(days), placeholderData: keepPreviousData });
