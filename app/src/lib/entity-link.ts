import { Routes } from "@/routes/routes";

interface EntityRoute {
    /** Lower-case noun for buttons and hints ("Open deal"). */
    noun: string;
    /** The record's page from its id. */
    href: (id: string) => string;
}

/**
 * The one map from a record type (`RecordEntityType` in the API: activity rows, notifications, favorites, task links)
 * to its page in the app. Add a type here when its module gets a detail page; every caller picks it up.
 */
const ENTITY_ROUTES: Partial<Record<string, EntityRoute>> = {
    PROJECT: { noun: "project", href: Routes.projects.project },
    TASK: { noun: "task", href: Routes.tasks.task },
    CALENDAR_EVENT: { noun: "event", href: Routes.calendar.event },
    CALENDAR_BOOKING: { noun: "booking", href: Routes.calendar.booking },
    CRM_COMPANY: { noun: "company", href: Routes.crm.company },
    CRM_CONTACT: { noun: "contact", href: Routes.crm.contact },
    CRM_DEAL: { noun: "deal", href: Routes.crm.deal },
    CRM_LEAD: { noun: "lead", href: Routes.crm.lead },
    PROPOSAL: { noun: "proposal", href: Routes.proposals.proposal },
    CONTRACT: { noun: "contract", href: Routes.contracts.contract },
    TICKET: { noun: "ticket", href: Routes.support.ticket },
    SUPPORT_CONVERSATION: { noun: "conversation", href: Routes.support.conversation },
    KNOWLEDGE_ARTICLE: { noun: "article", href: Routes.support.article },
    WIKI_PAGE: { noun: "page", href: Routes.docs.page },
    WIKI_SPACE: { noun: "space", href: Routes.docs.space },
    WIKI_CHECKLIST: { noun: "checklist", href: Routes.docs.checklist },
    WIKI_POLL: { noun: "poll", href: Routes.docs.poll },
    CUSTOM_FORM: { noun: "form", href: Routes.docs.form },
    DOCUMENT: { noun: "file", href: Routes.files.document },
    INVOICE: { noun: "invoice", href: Routes.billing.invoice },
    PAYMENT: { noun: "payment", href: Routes.billing.payment },
    SUBSCRIPTION: { noun: "subscription", href: Routes.billing.subscription },
    EXPENSE_CLAIM: { noun: "expense claim", href: Routes.expenses.claim },
    FINANCIAL_RECORD: { noun: "expense", href: Routes.expenses.record },
    EMPLOYEE: { noun: "employee", href: (id) => Routes.people.employee(id) },
    PERFORMANCE_REVIEW: { noun: "review", href: Routes.people.review },
    TIMESHEET: { noun: "timesheet", href: Routes.time.timesheet },
    CAMPAIGN: { noun: "campaign", href: Routes.campaigns.detail },
    COMM_MESSAGE: { noun: "message", href: Routes.campaigns.message },
    COMM_TEMPLATE: { noun: "template", href: Routes.campaigns.template },
    CHANNEL: { noun: "channel", href: Routes.messages.channel },
    AUTOMATION_RULE: { noun: "workflow", href: Routes.automation.workflow },
    AUTOMATION_RUN: { noun: "run", href: Routes.automation.run },
    SCHEDULED_JOB: { noun: "job", href: Routes.automation.job },
    BOARD: { noun: "board", href: Routes.boards.board },
    NOTIFICATION: { noun: "notification", href: Routes.notifications.notification },
};

/** In-app route of a record (null when the type has no detail page yet). */
export function entityLink(entityType: string | null | undefined, entityId: string | null | undefined): string | null {
    if (!entityType || !entityId) return null;
    return ENTITY_ROUTES[entityType]?.href(entityId) ?? null;
}

/** Lower-case noun of a record type ("deal"), or null when unknown. */
export function entityNoun(entityType: string | null | undefined): string | null {
    return (entityType && ENTITY_ROUTES[entityType]?.noun) || null;
}

/** First path segment → noun, for deep links that name no record type (`/crm/deals/…` → "deal"). */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PATH_NOUNS: [RegExp, string][] = Object.values(ENTITY_ROUTES).map((r) => {
    const path = escapeRe(r!.href("__id__").split("?")[0]).replace("__id__", "[^/?#]+");
    return [new RegExp(`^${path}(?:[/?#]|$)`), r!.noun];
});

/**
 * Where a record-related item (notification, activity) leads and what to call the button: an in-app deep link the
 * source sent wins, else the record's page from its type and id. `label` is "Open deal", "Open proposal", or "Open".
 */
export function recordTarget(item: { action_url?: string | null; entity_type?: string | null; entity_id?: string | null }): { href: string; label: string } | null {
    const deepLink = item.action_url && item.action_url.startsWith("/") && !item.action_url.startsWith("//") ? item.action_url : null;
    const href = deepLink ?? entityLink(item.entity_type, item.entity_id);
    if (!href) return null;
    const noun = entityNoun(item.entity_type) ?? PATH_NOUNS.find(([re]) => re.test(href))?.[1] ?? null;
    return { href, label: noun ? `Open ${noun}` : "Open" };
}
