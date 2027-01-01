import type { PortalFeature, PortalSession } from "@/features/portal/interfaces/portal.interfaces";
import { Routes } from "@/routes/routes";

export type PortalNavKey = "home" | "projects" | "approvals" | "requests" | "messages" | "documents" | "agreements" | "billing" | "help";

export interface PortalNavEntry {
    key: PortalNavKey;
    label: string;
    to: string;
    perms?: string[];
    feature?: PortalFeature;
    end?: boolean;
}

/**
 * Portal navigation (07 §3), in display order. The top bar renders it, and the dashboard orders its summary
 * cards by it, so both always follow the same order.
 */
export const PORTAL_NAV: PortalNavEntry[] = [
    { key: "home", label: "Dashboard", to: Routes.portal.home, end: true },
    { key: "projects", label: "Projects", to: Routes.portal.projects, perms: ["portal.projects.read"], feature: "projects" },
    { key: "approvals", label: "Approvals", to: Routes.portal.approvals, perms: ["portal.deliverables.approve"], feature: "projects" },
    { key: "requests", label: "Requests", to: Routes.portal.requests, perms: ["portal.requests.read", "portal.requests.create"], feature: "requests" },
    { key: "messages", label: "Messages", to: Routes.portal.messages, perms: ["portal.conversations.participate"], feature: "conversations" },
    { key: "documents", label: "Documents", to: Routes.portal.documents, perms: ["portal.documents.read"], feature: "documents" },
    { key: "agreements", label: "Agreements", to: Routes.portal.agreements, perms: ["portal.proposals.read", "portal.contracts.read"] },
    { key: "billing", label: "Billing", to: Routes.portal.billing, perms: ["portal.invoices.read"], feature: "billing" },
    { key: "help", label: "Help", to: Routes.portal.help, feature: "knowledge" },
];

export const isPortalNavVisible = (s: PortalSession, n: PortalNavEntry) =>
    (!n.feature || s.features[n.feature] !== false) && (!n.perms || n.perms.some((p) => s.permissions.includes(p)));

/** Position of a section in the navigation (unknown keys go last). */
export const portalNavIndex = (key: PortalNavKey) => {
    const i = PORTAL_NAV.findIndex((n) => n.key === key);
    return i === -1 ? PORTAL_NAV.length : i;
};
