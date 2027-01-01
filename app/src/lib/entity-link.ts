import { Routes } from "@/routes/routes";

/** In-app route of a record referenced by an activity row (null when the module has no detail page yet). */
export function entityLink(entityType: string | null | undefined, entityId: string | null | undefined): string | null {
    if (!entityType || !entityId) return null;
    switch (entityType) {
        case "PROJECT":
            return Routes.projects.project(entityId);
        case "TASK":
            return Routes.tasks.task(entityId);
        case "CALENDAR_EVENT":
            return Routes.calendar.event(entityId);
        case "CALENDAR_BOOKING":
            return Routes.calendar.booking(entityId);
        case "CRM_COMPANY":
            return Routes.crm.company(entityId);
        case "CRM_CONTACT":
            return Routes.crm.contact(entityId);
        case "CRM_DEAL":
            return Routes.crm.deal(entityId);
        case "CRM_LEAD":
            return Routes.crm.lead(entityId);
        case "PROPOSAL":
            return Routes.proposals.proposal(entityId);
        case "CONTRACT":
            return Routes.contracts.contract(entityId);
        case "TICKET":
            return Routes.support.ticket(entityId);
        case "WIKI_PAGE":
            return Routes.docs.page(entityId);
        default:
            return null;
    }
}
