import type { PortalAttentionCounts, PortalFeature, PortalSession } from "@/features/portal/interfaces/portal.interfaces";
import { CheckCircle2, FolderKanban, House, MessagesSquare, Receipt, type LucideIcon } from "lucide-react";
import { Routes } from "@/routes/routes";

export type PortalNavKey = "home" | "projects" | "approvals" | "support" | "documents" | "agreements" | "billing" | "help";

export interface PortalNavEntry {
    key: PortalNavKey;
    label: string;
    to: string;
    perms?: string[];
    /** Shown when any of these portal features is on (and any of `perms` is held). */
    features?: PortalFeature[];
    end?: boolean;
    /** Other paths that belong to this entry: it is highlighted on them too. */
    also?: string[];
    /** Attention counts added up for its badge (defaults to the entry key). */
    attention?: (keyof PortalAttentionCounts)[];
    /** Also in the bottom bar on phones (with this icon); the rest stay in the menu. */
    bottom?: LucideIcon;
    /** Shorter name in the bottom bar. */
    bottomLabel?: string;
}

/**
 * Portal navigation (07 §3), in display order. The top bar renders it, and the dashboard orders its summary
 * cards by it, so both always follow the same order.
 */
export const PORTAL_NAV: PortalNavEntry[] = [
    { key: "home", label: "Dashboard", to: Routes.portal.home, end: true, bottom: House, bottomLabel: "Home" },
    { key: "projects", label: "Projects", to: Routes.portal.projects, perms: ["portal.projects.read"], features: ["projects"], bottom: FolderKanban },
    { key: "approvals", label: "Approvals", to: Routes.portal.approvals, perms: ["portal.deliverables.approve"], features: ["projects"], bottom: CheckCircle2 },
    // Messages and Requests: one entry with two tabs (pages/support-tabs.tsx). Opens Messages, or Requests when messages are off.
    { key: "support", label: "Support", to: Routes.portal.messages, perms: ["portal.conversations.participate", "portal.requests.read", "portal.requests.create"], features: ["conversations", "requests"], also: [Routes.portal.requests], attention: ["messages", "requests"], bottom: MessagesSquare },
    { key: "documents", label: "Documents", to: Routes.portal.documents, perms: ["portal.documents.read"], features: ["documents"] },
    { key: "agreements", label: "Agreements", to: Routes.portal.agreements, perms: ["portal.proposals.read", "portal.contracts.read"] },
    { key: "billing", label: "Billing", to: Routes.portal.billing, perms: ["portal.invoices.read"], features: ["billing"], bottom: Receipt },
    { key: "help", label: "Help", to: Routes.portal.help, features: ["knowledge"] },
];

/** Bottom bar order on phones: Home in the middle, so the bar always has one section selected. */
export const PORTAL_BOTTOM_ORDER: PortalNavKey[] = ["projects", "approvals", "home", "support", "billing"];

export const isPortalNavVisible = (s: PortalSession, n: PortalNavEntry) =>
    (!n.features || n.features.some((f) => s.features[f] !== false)) && (!n.perms || n.perms.some((p) => s.permissions.includes(p)));

/** Position of a section in the navigation (unknown keys go last). */
export const portalNavIndex = (key: PortalNavKey) => {
    const i = PORTAL_NAV.findIndex((n) => n.key === key);
    return i === -1 ? PORTAL_NAV.length : i;
};

const hasAny = (s: PortalSession, perms: string[]) => perms.some((p) => s.permissions.includes(p));

/** Tabs of Support (Messages and Requests) the customer may open, in tab order. */
export const portalSupportTabs = (s: PortalSession) => ({
    messages: s.features.conversations !== false && hasAny(s, ["portal.conversations.participate"]),
    requests: s.features.requests !== false && hasAny(s, ["portal.requests.read", "portal.requests.create"]),
});

/** Where an entry opens: Support opens Messages, or Requests when Messages is not available. */
export const portalNavTo = (s: PortalSession, n: PortalNavEntry) =>
    n.key === "support" && !portalSupportTabs(s).messages ? Routes.portal.requests : n.to;
