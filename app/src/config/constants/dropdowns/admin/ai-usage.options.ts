import type { DropdownOption } from "@/lib/dropdown-option-label.utils";
import type { AiOperation, AiProvider, AiUsageStatus } from "@/features/admin/ai-usage/interfaces/ai-usage.interfaces";
import { Routes } from "@/routes/routes";

/** AiUsageEvent.status (01 §157). */
export const AiUsageStatusFormOptions: DropdownOption<AiUsageStatus>[] = [
    { id: "SUCCEEDED", label: "Succeeded" },
    { id: "FAILED", label: "Failed" },
    { id: "BLOCKED", label: "Blocked by spend limit" },
];
export const AiUsageStatusFilterOptions: DropdownOption<AiUsageStatus | "all">[] = [{ id: "all", label: "All outcomes" }, ...AiUsageStatusFormOptions];

/** AiUsageEvent.operation. */
export const AiOperationOptions: DropdownOption<AiOperation>[] = [
    { id: "TEXT", label: "Text" },
    { id: "OBJECT", label: "Structured output" },
    { id: "EMBEDDING", label: "Embeddings" },
    { id: "AGENT_TURN", label: "Agent turn" },
    { id: "JUDGE", label: "Classification" },
];

/** AI providers (IntegrationProvider, AI category + TypeSafe). */
export const AiProviderOptions: DropdownOption<AiProvider>[] = [
    { id: "OPENAI", label: "OpenAI" },
    { id: "ANTHROPIC", label: "Anthropic" },
    { id: "TYPESAFE", label: "TypeSafe" },
];
export const AiProviderFilterOptions: DropdownOption<AiProvider | "all">[] = [{ id: "all", label: "All providers" }, ...AiProviderOptions];

/** Period presets of the AI usage page; `custom` uses the date range picker. */
export type AiUsagePeriod = "24h" | "7d" | "30d" | "90d" | "mtd" | "custom";
export const AiUsagePeriodOptions: DropdownOption<Exclude<AiUsagePeriod, "custom">>[] = [
    { id: "24h", label: "24 hours" },
    { id: "7d", label: "7 days" },
    { id: "30d", label: "30 days" },
    { id: "90d", label: "90 days" },
    { id: "mtd", label: "This month" },
];

/** Which measure the usage chart stacks. */
export type AiUsageMetric = "cost" | "calls" | "tokens";
export const AiUsageMetricOptions: DropdownOption<AiUsageMetric>[] = [
    { id: "cost", label: "Spend" },
    { id: "calls", label: "Calls" },
    { id: "tokens", label: "Tokens" },
];

/** Who made a call (AI usage leaderboard). */
export const AiUsageActorKindOptions: DropdownOption<"member" | "service_account" | "api_key" | "system">[] = [
    { id: "member", label: "Member" },
    { id: "service_account", label: "Service account" },
    { id: "api_key", label: "API key" },
    { id: "system", label: "Background work" },
];

/** Record types an AI call can be about: label and the app page that opens one (null = no page). */
export const AiUsageRecordTypeOptions: (DropdownOption & { path: ((id: string) => string) | null })[] = [
    { id: "proposal", label: "Proposal", path: (id) => Routes.proposals.proposal(id) },
    { id: "contract", label: "Contract", path: (id) => Routes.contracts.contract(id) },
    { id: "project", label: "Project", path: (id) => Routes.projects.project(id) },
    { id: "board", label: "Board", path: (id) => Routes.boards.board(id) },
    { id: "support_conversation", label: "Support conversation", path: (id) => Routes.support.conversation(id) },
    { id: "assistant_conversation", label: "Assistant chat", path: null },
    { id: "release", label: "Release", path: (id) => Routes.tasks.release(id) },
    { id: "campaign", label: "Campaign", path: (id) => Routes.campaigns.detail(id) },
    { id: "comm_template", label: "Email template", path: (id) => Routes.campaigns.template(id) },
    { id: "automation_rule", label: "Workflow", path: (id) => Routes.automation.workflow(id) },
    { id: "wiki_page", label: "Docs page", path: (id) => Routes.docs.page(id) },
    { id: "invoice_import", label: "Invoice import", path: (id) => Routes.expenses.import(id) },
    { id: "channel", label: "Messages channel", path: (id) => Routes.messages.channel(id) },
];

/** Weekday labels of the heatmap, index = Postgres `dow` (0 = Sunday). */
export const WeekdayShortOptions: DropdownOption<"0" | "1" | "2" | "3" | "4" | "5" | "6">[] = [
    { id: "0", label: "Sun" },
    { id: "1", label: "Mon" },
    { id: "2", label: "Tue" },
    { id: "3", label: "Wed" },
    { id: "4", label: "Thu" },
    { id: "5", label: "Fri" },
    { id: "6", label: "Sat" },
];
