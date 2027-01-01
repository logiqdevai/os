import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { CountrySelect } from "@/components/ui/country-select";
import { getBrowserCountry } from "@/lib/locale-codes.utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { invitationAuthPath, useInvitation, useSignUp } from "@/features/session/hooks/use-session";
import { signUpSchema, type SignUpFormValues } from "@/features/session/validation-schemas/session.schema";
import { getApiErrorMessage } from "@/lib/api-error";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { ListSkeleton } from "@/components/ui/states";
import { AuthCard, FieldError } from "@/pages/auth/components/auth-card";
import { Routes } from "@/routes/routes";

/**
 * Create account — /auth/sign-up. Without an invitation it creates the person's agency workspace (agency name + country).
 * `?invitation=<token>` (from /auth/invite/:token when the invited email has no account): the email is the invited one
 * and cannot be changed, no workspace is created, and the person joins the inviting organization. A customer portal
 * invitation shows the client company and its country read-only; a name the invitation carries (the matching CRM contact's) is read-only too.
 * @api GET /auth/invitations/:token · POST /auth/email/register
 */
export default function SignUpPage() {
    usePageMetadata({ title: "Create account" });
    const [params] = useSearchParams();
    const invitationToken = params.get("invitation");
    const invitation = useInvitation(invitationToken);
    const navigate = useNavigate();
    const signUp = useSignUp();
    const form = useForm<SignUpFormValues>({
        resolver: zodResolver(signUpSchema),
        values: {
            first_name: invitation.data?.invitee?.first_name ?? "",
            last_name: invitation.data?.invitee?.last_name ?? "",
            email: invitation.data?.email ?? "",
            password: "",
            organization_name: "",
            country: getBrowserCountry() ?? "",
        },
        resetOptions: { keepDirtyValues: true },
    });
    const country = useWatch({ control: form.control, name: "country" });

    const submit = form.handleSubmit((values) => {
        if (!invitationToken && !values.organization_name) {
            form.setError("organization_name", { message: "Enter your agency's name" });
            return;
        }
        signUp.mutate(
            { ...values, organization_name: invitationToken ? undefined : values.organization_name, country: invitationToken ? undefined : values.country || undefined, invitation_token: invitationToken ?? undefined },
            { onSuccess: () => navigate(invitation.data?.audience === "CUSTOMER_PORTAL" ? Routes.clientPortal.customerPortal : Routes.home.root, { replace: true }) }
        );
    });

    if (invitationToken && invitation.isLoading) return <ListSkeleton rows={3} />;
    // The invitation decides the page: an invited email that already has an account signs in instead (the invite page shows other states).
    if (invitationToken && (!invitation.data || invitation.data.status !== "PENDING")) return <Navigate to={Routes.auth.invite(encodeURIComponent(invitationToken))} replace />;
    if (invitationToken && invitation.data?.has_account) return <Navigate to={invitationAuthPath(invitationToken, true)} replace />;
    const inv = invitation.data;
    // A name the invitation carries (e.g. the CRM contact of a portal invitation) is fixed, like the invited email.
    const invitedFirstName = inv?.invitee?.first_name?.trim() || null;
    const invitedLastName = inv?.invitee?.last_name?.trim() || null;

    return (
        <AuthCard
            title={inv ? `Join ${inv.customer?.name ?? inv.organization.display_name}` : "Create your workspace"}
            description={inv ? `You were invited${inv.role ? ` as ${inv.role.name}` : ""}${inv.customer ? ` to the ${inv.organization.display_name} client portal` : ""}. Create your account to accept.` : "Run projects, clients, billing and your team from one place."}
            footer={
                inv ? undefined : (
                    <>
                        Already have an account?{" "}
                        <Link to={Routes.auth.signIn} className="font-medium text-foreground hover:underline">
                            Sign in
                        </Link>
                    </>
                )
            }
        >
            <form onSubmit={submit} className="space-y-4" noValidate>
                {signUp.isError && (
                    <Alert variant="destructive">
                        <AlertDescription>{getApiErrorMessage(signUp.error)}</AlertDescription>
                    </Alert>
                )}
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                        <Label htmlFor="first_name">First name</Label>
                        {invitedFirstName ? (
                            // The invitation names the person: shown, not editable, like the email (the form value comes from the invitation).
                            <Input id="first_name" value={invitedFirstName} disabled />
                        ) : (
                            <Input id="first_name" autoComplete="given-name" autoFocus {...form.register("first_name")} />
                        )}
                        <FieldError message={form.formState.errors.first_name?.message} />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="last_name">Last name</Label>
                        {invitedLastName ? (
                            <Input id="last_name" value={invitedLastName} disabled />
                        ) : (
                            <Input id="last_name" autoComplete="family-name" autoFocus={!!invitedFirstName} {...form.register("last_name")} />
                        )}
                        <FieldError message={form.formState.errors.last_name?.message} />
                    </div>
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="email">Work email</Label>
                    {invitationToken ? (
                        // The invitation fixes the address: shown, not editable (the form value comes from the invitation).
                        <Input id="email" type="email" value={invitation.data?.email ?? ""} disabled aria-describedby="email-hint" />
                    ) : (
                        <Input id="email" type="email" autoComplete="email" {...form.register("email")} />
                    )}
                    {invitationToken && <p id="email-hint" className="text-xs text-muted-foreground">The invitation was sent to this address.</p>}
                    <FieldError message={form.formState.errors.email?.message} />
                </div>
                <div className="space-y-1.5">
                    <Label htmlFor="password">Password</Label>
                    <PasswordInput id="password" autoComplete="new-password" {...form.register("password")} />
                    <FieldError message={form.formState.errors.password?.message} />
                </div>
                {!invitationToken && (
                    <div className="space-y-1.5">
                        <Label htmlFor="organization_name">Agency name</Label>
                        <Input id="organization_name" autoComplete="organization" placeholder="Acme Studio" {...form.register("organization_name")} />
                        <FieldError message={form.formState.errors.organization_name?.message} />
                    </div>
                )}
                {inv?.customer && (
                    // Customer portal invitation: the person joins their company's portal, so company and country come from
                    // the agency's CRM records (company, or the matching contact's address) and are shown read-only.
                    <>
                        <div className="space-y-1.5">
                            <Label htmlFor="company">Company</Label>
                            <Input id="company" value={inv.customer.name} disabled />
                        </div>
                        {inv.customer.country && (
                            <div className="space-y-1.5">
                                <Label htmlFor="country">Country</Label>
                                <CountrySelect id="country" value={inv.customer.country} onChange={() => undefined} disabled />
                            </div>
                        )}
                    </>
                )}
                {!invitationToken && (
                    <div className="space-y-1.5">
                        <Label htmlFor="country">Country</Label>
                        <CountrySelect id="country" value={country} onChange={(c) => form.setValue("country", c)} emptyLabel="Not set" />
                        <p className="text-xs text-muted-foreground">Used for your default tax rates.</p>
                    </div>
                )}
                <Button type="submit" className="w-full" size="lg" loading={signUp.isPending}>
                    {invitationToken ? "Create account and join" : "Create workspace"}
                </Button>
            </form>
        </AuthCard>
    );
}
