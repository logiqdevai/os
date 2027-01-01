import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CountBadge } from "@/components/ui/count-badge";
import { usePortalAttention } from "@/features/portal/hooks/use-portal";
import { Routes } from "@/routes/routes";
import { portalSupportTabs } from "../portal-nav";
import { usePortal } from "./portal-context";
import { PortalHeader } from "./portal-ui";

export type SupportTab = "messages" | "requests";

const TABS: { id: SupportTab; label: string; to: string }[] = [
    { id: "messages", label: "Messages", to: Routes.portal.messages },
    { id: "requests", label: "Requests", to: Routes.portal.requests },
];

/**
 * Header of the Support section (portal nav "Support"): Messages (the company's chat with the team) and Requests
 * (tracked questions, bugs and changes) as two tabs, like Agreements. Each tab is its own route; a tab shows only when
 * its portal feature is on and the role may use it, and the tab bar hides when only one is left.
 * @perm portal.conversations.participate (Messages) · portal.requests.read / portal.requests.create (Requests)
 */
export function SupportHeader({ tab, actions }: { tab: SupportTab; actions?: ReactNode }) {
    const { session } = usePortal();
    const navigate = useNavigate();
    const allowed = portalSupportTabs(session);
    const tabs = TABS.filter((t) => allowed[t.id]);
    const attention = usePortalAttention().data;
    return (
        <>
            <PortalHeader title="Support" description="Chat with the team, or open a request for questions, bugs and changes you want tracked." actions={actions} />
            {tabs.length > 1 && (
                <Tabs value={tab} onValueChange={(v) => navigate(TABS.find((t) => t.id === v)!.to)} className="mb-4">
                    <TabsList>
                        {tabs.map((t) => (
                            <TabsTrigger key={t.id} value={t.id} className="gap-1.5">
                                {t.label}
                                {!!attention?.[t.id] && <CountBadge count={attention[t.id] ?? 0} className="static ring-0 shadow-none" />}
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>
            )}
        </>
    );
}
