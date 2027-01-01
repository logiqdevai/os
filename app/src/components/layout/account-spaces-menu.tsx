import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { useSessionData, useSwitchOrganization } from "@/features/session/hooks/use-session";
import { usePortalMemberships } from "@/features/portal/hooks/use-portal";
import { initials } from "@/lib/format";
import { usePortalStore } from "@/stores/portal";
import { Routes } from "@/routes/routes";

/** Where the account menu is shown: the agency workspace shell or the customer portal shell. */
export type AccountSpace = "workspace" | "portal";

/**
 * One person can be a member of agency workspaces (memberships) and a client in customer portals
 * (CustomerPortalMembership) at the same time — even of the same organization. Both account menus render this
 * group so every space the account can open is one click away, whichever shell the person is in.
 */
export function AccountSpacesMenuGroup({ current, workspaceActions }: { current: AccountSpace; workspaceActions?: ReactNode }) {
    const session = useSessionData();
    const navigate = useNavigate();
    const switchOrg = useSwitchOrganization();
    const portalMembershipId = usePortalStore((s) => s.membership_id);
    const setPortalMembership = usePortalStore((s) => s.setMembership);
    const hasPortal = !!session?.customer_memberships.some((m) => m.status === "ACTIVE");
    const portals = usePortalMemberships(hasPortal).data ?? [];
    if (!session) return null;

    const openWorkspace = (organizationId: string) => {
        if (organizationId !== session.active_organization?.id) switchOrg.mutate(organizationId);
        else if (current !== "workspace") navigate(Routes.home.root);
    };
    const openPortal = (membershipId: string) => {
        setPortalMembership(membershipId);
        navigate(Routes.clientPortal.customerPortal);
    };

    return (
        <>
            {session.organizations.length > 0 && (
                <>
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Workspaces</DropdownMenuLabel>
                    {session.organizations.map((org) => {
                        const isCurrent = current === "workspace" && org.id === session.active_organization?.id;
                        return (
                            <DropdownMenuItem key={org.id} disabled={switchOrg.isPending} onSelect={() => !isCurrent && openWorkspace(org.id)}>
                                <span className="grid size-5 shrink-0 place-items-center rounded bg-secondary text-[10px] font-semibold">{initials(org.display_name)}</span>
                                <span className="truncate">{org.display_name}</span>
                                {isCurrent && <Check className="ml-auto" />}
                            </DropdownMenuItem>
                        );
                    })}
                    {workspaceActions}
                </>
            )}
            {portals.length > 0 && (
                <>
                    {session.organizations.length > 0 && <DropdownMenuSeparator />}
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Client portals</DropdownMenuLabel>
                    {portals.map((p) => {
                        const isCurrent = current === "portal" && p.id === portalMembershipId;
                        return (
                            <DropdownMenuItem key={p.id} onSelect={() => !isCurrent && openPortal(p.id)}>
                                <span className="grid size-5 shrink-0 place-items-center rounded bg-secondary text-[10px] font-semibold">{initials(p.company?.name ?? p.organization.display_name)}</span>
                                <span className="min-w-0">
                                    <span className="block truncate">{p.company?.name ?? p.organization.display_name}</span>
                                    <span className="block truncate text-xs text-muted-foreground">{p.organization.display_name} portal</span>
                                </span>
                                {isCurrent && <Check className="ml-auto" />}
                            </DropdownMenuItem>
                        );
                    })}
                </>
            )}
        </>
    );
}
