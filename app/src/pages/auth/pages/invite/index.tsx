import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ListSkeleton } from "@/components/ui/states";
import { invitationAuthPath, useAcceptInvitation, useInvitation, useLogout, useSessionData } from "@/features/session/hooks/use-session";
import { isLoggedIn, useAuthStore } from "@/stores/auth";
import { getApiErrorMessage } from "@/lib/api-error";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatDate } from "@/lib/format";
import { AuthCard } from "@/pages/auth/components/auth-card";
import { Routes } from "@/routes/routes";

/**
 * /auth/invite/:token — the link in every invitation email (01 §65, 07 §2).
 * Signed out: goes straight on to sign in (the invited email has an account) or to create one — both keep the token and
 * lock the email to the invited address, and come back here afterwards. Signed in as the invited email: accept.
 * Signed in as someone else: "Sign out and continue" signs out and comes back to this page.
 * @api GET /auth/invitations/:token · POST /auth/invitations/accept
 */
export default function InvitePage() {
    usePageMetadata({ title: "Invitation" });
    const { token = "" } = useParams();
    const invitation = useInvitation(token);
    const auth = useAuthStore();
    const session = useSessionData();
    const accept = useAcceptInvitation();
    const navigate = useNavigate();
    const setOrganization = useAuthStore((s) => s.setOrganization);
    const logout = useLogout(Routes.auth.invite(token));

    if (invitation.isLoading) return <ListSkeleton rows={3} />;
    if (invitation.error || !invitation.data) {
        return (
            <AuthCard title="Invitation not found" footer={<Link to={Routes.auth.signIn} className="font-medium text-foreground hover:underline">Go to sign in</Link>}>
                <p className="text-[13px] text-body">This invitation link is invalid. Ask the person who invited you to send a new one.</p>
            </AuthCard>
        );
    }
    const inv = invitation.data;
    const signedIn = isLoggedIn(auth);
    const isInvitee = !!session && session.user.email.toLowerCase() === inv.email.toLowerCase();
    // Already accepted by the signed-in invitee (just signed up / in through it, or opened the link again): go in.
    if (inv.status === "ACCEPTED" && signedIn && isInvitee) return <Navigate to={inv.audience === "CUSTOMER_PORTAL" ? Routes.clientPortal.customerPortal : Routes.home.root} replace />;
    if (inv.status === "ACCEPTED" && signedIn && !session) return <ListSkeleton rows={3} />;
    if (inv.status !== "PENDING") {
        return (
            <AuthCard title="Invitation is no longer valid" footer={<Link to={Routes.home.root} className="font-medium text-foreground hover:underline">Continue</Link>}>
                <p className="text-[13px] text-body">This invitation is {inv.status.toLowerCase()}. Ask {inv.organization.display_name} for a new one.</p>
            </AuthCard>
        );
    }

    if (!signedIn) return <Navigate to={invitationAuthPath(token, inv.has_account)} replace />;
    const wrongAccount = !!session && !isInvitee;

    return (
        <AuthCard
            title={`Join ${inv.customer ? `${inv.customer.name} on ${inv.organization.display_name}` : inv.organization.display_name}`}
            description={`Invitation for ${inv.email}${inv.role ? ` · ${inv.role.name}` : ""} · expires ${formatDate(inv.expires_at)}`}
        >
            {accept.isError && (
                <Alert variant="destructive" className="mb-4">
                    <AlertDescription>{getApiErrorMessage(accept.error)}</AlertDescription>
                </Alert>
            )}
            {!session ? (
                <ListSkeleton rows={1} />
            ) : wrongAccount ? (
                <div className="space-y-4">
                    <p className="text-[13px] text-body">
                        You're signed in as <span className="font-medium text-foreground">{session.user.email}</span>. This invitation is for{" "}
                        <span className="font-medium text-foreground">{inv.email}</span>.
                    </p>
                    <Button className="w-full" size="lg" loading={logout.isPending} onClick={() => logout.mutate()}>
                        Sign out and continue
                    </Button>
                </div>
            ) : (
                <Button
                    className="w-full"
                    size="lg"
                    loading={accept.isPending}
                    onClick={() =>
                        accept.mutate(token, {
                            onSuccess: (res: { organization_id: string }) => {
                                // Customer portal invitations (07) give no agency membership: open the portal, not the agency app.
                                if (inv.audience === "CUSTOMER_PORTAL") {
                                    navigate(Routes.clientPortal.customerPortal, { replace: true });
                                    return;
                                }
                                setOrganization(res.organization_id);
                                navigate(Routes.home.root, { replace: true });
                            },
                        })
                    }
                >
                    Accept invitation
                </Button>
            )}
        </AuthCard>
    );
}
