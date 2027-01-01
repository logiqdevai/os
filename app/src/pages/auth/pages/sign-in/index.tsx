import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock, KeySquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { PinInput } from "@/components/ui/pin-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { invitationAuthPath, useDiscoverSso, useExchangeSsoToken, useInvitation, useSignIn, useVerifyMfa } from "@/features/session/hooks/use-session";
import { isMfaChallenge, type AuthResponse, type MfaChallenge } from "@/features/session/interfaces/session.interfaces";
import { signInSchema, type SignInFormValues } from "@/features/session/validation-schemas/session.schema";
import { getApiErrorMessage } from "@/lib/api-error";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { toast } from "@/hooks/use-toast";
import { ListSkeleton } from "@/components/ui/states";
import { AuthCard, FieldError } from "@/pages/auth/components/auth-card";
import { Routes } from "@/routes/routes";

const safeNext = (next: string | null | undefined) => (next && next.startsWith("/") && !next.startsWith("//") ? next : Routes.home.root);

/** `?sso_error=` codes set by the API after a failed single sign-on (01 §69). Plain words; nothing secret. */
const SSO_ERRORS: Record<string, string> = {
    sso_state_invalid: "The single sign-on took too long or was started in another browser. Try again.",
    sso_not_available: "Single sign-on is not available for this organization.",
    sso_domain_not_verified: "Your email domain is not verified for this organization's single sign-on. Contact your administrator.",
    sso_not_provisioned: "You don't have access to this organization yet. Ask an administrator to invite you.",
    sso_no_email: "Your identity provider didn't send your email address. Contact your administrator.",
    sso_email_unverified: "Your identity provider reports that your email address is not verified.",
    user_inactive: "This account is not active. Contact your administrator.",
    membership_inactive: "Your access to this organization is suspended or ended.",
    sso_idp_error: "Your identity provider did not complete the sign-in.",
    sso_logout_invalid: "Your identity provider's sign-out message could not be verified. You are signed out of Logiqdev OS.",
    sso_logout_unsigned: "Your identity provider's sign-out message was not signed. You are signed out of Logiqdev OS.",
};
const ssoErrorMessage = (code: string) => SSO_ERRORS[code] ?? "Single sign-on failed. Try again or contact your administrator.";
const apiErrorCode = (error: unknown) => (error as { response?: { data?: { code?: string } } } | null)?.response?.data?.code;

/**
 * Sign in — /auth/sign-in. Password first; accounts with MFA then enter a code or a recovery code (01 §74).
 * `?reason=idle` explains a sign-out after the organization's idle timeout (01 §73).
 * `?invitation=<token>` (from /auth/invite/:token when the invited email has an account): the email is the invited one
 * and cannot be changed; after signing in the person returns to the invitation to accept it.
 * Single sign-on (01 §69): "Sign in with SSO" asks for the email, POST /auth/sso/discover finds the organization's
 * identity provider and the browser goes to its start URL. The API comes back here with `#sso_token=` (traded at
 * POST /auth/sso/exchange for the session or the MFA step) or `?sso_error=<code>`. A password sign-in refused with
 * `sso_required` (01 §73) switches to the SSO form.
 * @api POST /auth/email/login → session | { mfa_required, mfa_token } · POST /auth/mfa/verify · POST /auth/sso/discover · POST /auth/sso/exchange
 */
export default function SignInPage() {
    usePageMetadata({ title: "Sign in" });
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const signIn = useSignIn();
    const [challenge, setChallenge] = useState<MfaChallenge | null>(null);
    const invitationToken = params.get("invitation");
    const invitation = useInvitation(invitationToken);
    const invitedEmail = invitation.data?.email;
    const form = useForm<SignInFormValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: "", password: "" } });
    useEffect(() => {
        if (invitedEmail) form.setValue("email", invitedEmail);
    }, [invitedEmail, form]);
    const next = invitationToken ? Routes.auth.invite(encodeURIComponent(invitationToken)) : params.get("next");
    const idle = params.get("reason") === "idle";
    const passwordReset = params.get("reason") === "password-reset";
    // Back from the identity provider after single logout (01 §69).
    const ssoSignedOut = params.get("signed_out") === "sso";
    const ssoError = params.get("sso_error");
    const [ssoMode, setSsoMode] = useState(false);
    const [ssoNext, setSsoNext] = useState<string | null>(null);
    const exchange = useExchangeSsoToken();
    const exchanged = useRef(false);

    // Back from the identity provider: the single-use token is in the fragment (never sent to servers). Remove it from
    // the address bar at once, then trade it for the session.
    useEffect(() => {
        if (exchanged.current) return;
        const token = new URLSearchParams(window.location.hash.slice(1)).get("sso_token");
        if (!token) return;
        exchanged.current = true;
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        exchange.mutate(token, {
            onSuccess: (res) => {
                setSsoNext(res.next ?? null);
                if (isMfaChallenge(res)) setChallenge(res);
                else enter(res, res.next);
            },
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once for the token in the URL
    }, []);

    // 01 §73: the organization requires SSO for this email domain — continue with the SSO form.
    useEffect(() => {
        if (apiErrorCode(signIn.error) === "sso_required") setSsoMode(true);
    }, [signIn.error]);

    const enter = (res: AuthResponse, target: string | null | undefined = next) => {
        // Not a success message: only warn when the user is about to run out of recovery codes.
        if (typeof res.recovery_codes_remaining === "number" && res.recovery_codes_remaining <= 2) {
            toast({
                variant: "destructive",
                title: `Only ${res.recovery_codes_remaining} recovery code${res.recovery_codes_remaining === 1 ? "" : "s"} left`,
                description: "Create new codes in Settings → Two-step verification.",
            });
        }
        navigate(res.mfa_enrollment_required ? `/mfa-setup?next=${encodeURIComponent(safeNext(target))}` : safeNext(target), { replace: true });
    };

    const submit = form.handleSubmit((values) =>
        signIn.mutate(values, { onSuccess: (res) => (isMfaChallenge(res) ? setChallenge(res) : enter(res)) })
    );

    if (challenge) return <MfaStep challenge={challenge} onBack={() => { setChallenge(null); form.setValue("password", ""); }} onSignedIn={(res) => enter(res, ssoNext ?? next)} />;
    if (exchange.isPending || (exchange.isSuccess && !challenge)) {
        return (
            <AuthCard title="Signing you in" description="Finishing single sign-on…">
                <ListSkeleton rows={2} />
            </AuthCard>
        );
    }
    if (ssoMode && !invitationToken) {
        return (
            <SsoStep
                defaultEmail={form.getValues("email")}
                required={apiErrorCode(signIn.error) === "sso_required"}
                next={next}
                onBack={() => { setSsoMode(false); signIn.reset(); }}
            />
        );
    }
    if (invitationToken && invitation.isLoading) return <ListSkeleton rows={3} />;
    // The invitation decides the page: an invited email without an account signs up instead (the invite page shows other states).
    if (invitationToken && (!invitation.data || invitation.data.status !== "PENDING")) return <Navigate to={Routes.auth.invite(encodeURIComponent(invitationToken))} replace />;
    if (invitationToken && invitation.data && !invitation.data.has_account) return <Navigate to={invitationAuthPath(invitationToken, false)} replace />;
    const inv = invitation.data;

    return (
        <AuthCard
            title={inv ? `Sign in to join ${inv.customer?.name ?? inv.organization.display_name}` : "Sign in"}
            description={inv ? `You were invited${inv.role ? ` as ${inv.role.name}` : ""}${inv.customer ? ` to the ${inv.organization.display_name} client portal` : ""}. Sign in with your account to accept.` : "Welcome back. Sign in to your agency workspace."}
            footer={
                inv ? undefined : (
                    <>
                        New to Logiqdev OS?{" "}
                        <Link to={`${Routes.auth.signUp}${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-foreground hover:underline">
                            Create an account
                        </Link>
                    </>
                )
            }
        >
            <form onSubmit={submit} className="space-y-4" noValidate>
                {idle && !signIn.isError && (
                    <Alert>
                        <Clock className="size-4" />
                        <AlertDescription>You were signed out after a period of inactivity. Sign in again to continue.</AlertDescription>
                    </Alert>
                )}
                {ssoSignedOut && !signIn.isError && (
                    <Alert>
                        <AlertDescription>You are signed out of Logiqdev OS and your identity provider.</AlertDescription>
                    </Alert>
                )}
                {passwordReset && !signIn.isError && (
                    <Alert>
                        <AlertDescription>Your password was updated. Sign in with your new password.</AlertDescription>
                    </Alert>
                )}
                {signIn.isError && (
                    <Alert variant="destructive">
                        <AlertDescription>{getApiErrorMessage(signIn.error)}</AlertDescription>
                    </Alert>
                )}
                {!signIn.isError && (ssoError || exchange.isError) && (
                    <Alert variant="destructive">
                        <AlertDescription>{exchange.isError ? getApiErrorMessage(exchange.error) : ssoErrorMessage(ssoError ?? "")}</AlertDescription>
                    </Alert>
                )}
                <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    {inv ? (
                        // The invitation fixes the address: shown, not editable (the form value comes from the invitation).
                        <>
                            <Input id="email" type="email" value={inv.email} disabled aria-describedby="email-hint" />
                            <p id="email-hint" className="text-xs text-muted-foreground">The invitation was sent to this address.</p>
                        </>
                    ) : (
                        <Input id="email" type="email" autoComplete="email" autoFocus {...form.register("email")} />
                    )}
                    <FieldError message={form.formState.errors.email?.message} />
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <Label htmlFor="password">Password</Label>
                        <Link to={Routes.auth.forgotPassword} className="text-xs text-muted-foreground hover:text-foreground">
                            Forgot password?
                        </Link>
                    </div>
                    <PasswordInput id="password" autoComplete="current-password" autoFocus={!!inv} {...form.register("password")} />
                    <FieldError message={form.formState.errors.password?.message} />
                </div>
                <Button type="submit" className="w-full" size="lg" loading={signIn.isPending}>
                    Sign in
                </Button>
                {!inv && (
                    <Button type="button" variant="outline" className="w-full" size="lg" onClick={() => setSsoMode(true)}>
                        <KeySquare /> Sign in with SSO
                    </Button>
                )}
            </form>
        </AuthCard>
    );
}

/** Email → the organization's identity provider (by verified domain) → the browser goes there. */
function SsoStep({ defaultEmail, required, next, onBack }: { defaultEmail: string; required: boolean; next: string | null; onBack: () => void }) {
    const discover = useDiscoverSso();
    const [email, setEmail] = useState(defaultEmail);
    const [notFound, setNotFound] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const valid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!valid) return;
        setNotFound(false);
        discover.mutate(
            { email: email.trim(), next },
            {
                onSuccess: (res) => {
                    if (!res.sso) return setNotFound(true);
                    setLeaving(true);
                    window.location.assign(res.start_url);
                },
            }
        );
    };

    return (
        <AuthCard
            title="Sign in with SSO"
            description={required ? "Your organization requires single sign-on. Continue with your company's identity provider." : "Enter your work email. We'll send you to your organization's identity provider."}
            footer={!required && <button type="button" onClick={onBack} className="font-medium text-foreground hover:underline">Sign in with a password</button>}
        >
            <form onSubmit={submit} className="space-y-4" noValidate>
                {discover.isError && (
                    <Alert variant="destructive">
                        <AlertDescription>{getApiErrorMessage(discover.error)}</AlertDescription>
                    </Alert>
                )}
                {notFound && (
                    <Alert variant="destructive">
                        <AlertDescription>Single sign-on is not set up for this email domain. Sign in with your password instead.</AlertDescription>
                    </Alert>
                )}
                <div className="space-y-1.5">
                    <Label htmlFor="sso-email">Work email</Label>
                    <Input id="sso-email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <Button type="submit" className="w-full" size="lg" disabled={!valid} loading={discover.isPending || leaving}>
                    Continue
                </Button>
                {required && (
                    <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={onBack}>
                        Use a different email
                    </button>
                )}
            </form>
        </AuthCard>
    );
}

function MfaStep({ challenge, onBack, onSignedIn }: { challenge: MfaChallenge; onBack: () => void; onSignedIn: (res: AuthResponse) => void }) {
    const verify = useVerifyMfa();
    const [useRecovery, setUseRecovery] = useState(false);
    const [value, setValue] = useState("");
    const expired = (verify.error as { response?: { data?: { code?: string } } } | null)?.response?.data?.code === "mfa_challenge_expired";
    const valid = useRecovery ? value.trim().length >= 10 : value.length === 6;

    const send = (v: string) => {
        if (verify.isPending) return;
        verify.mutate(
            { mfa_token: challenge.mfa_token, ...(useRecovery ? { recovery_code: v.trim() } : { code: v }) },
            { onSuccess: onSignedIn, onError: () => setValue("") }
        );
    };
    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (valid) send(value);
    };

    return (
        <AuthCard
            title="Two-step verification"
            description={useRecovery ? "Enter one of the recovery codes you saved when you set up two-step verification." : "Enter the 6-digit code from your authenticator app."}
            footer={<button type="button" onClick={onBack} className="font-medium text-foreground hover:underline">Back to sign in</button>}
        >
            <form onSubmit={submit} className="space-y-4" noValidate>
                {verify.isError && (
                    <Alert variant="destructive">
                        <AlertDescription>{getApiErrorMessage(verify.error)}</AlertDescription>
                    </Alert>
                )}
                {useRecovery ? (
                    <div className="space-y-1.5">
                        <Label htmlFor="mfa-code">Recovery code</Label>
                        <Input
                            id="mfa-code"
                            autoFocus
                            autoComplete="one-time-code"
                            placeholder="abcde-fghjk"
                            className="font-mono text-base tracking-[0.3em]"
                            value={value}
                            disabled={expired}
                            onChange={(e) => setValue(e.target.value.slice(0, 24))}
                        />
                    </div>
                ) : (
                    // The code is sent as soon as the sixth digit is in: no button to press.
                    <div className="flex flex-col items-center gap-2">
                        <PinInput
                            id="mfa-code"
                            autoFocus
                            value={value}
                            onChange={(v) => { setValue(v); if (verify.isError && !expired) verify.reset(); }}
                            onComplete={send}
                            disabled={expired || verify.isPending}
                            invalid={verify.isError}
                            aria-label="6-digit code from your authenticator app"
                        />
                        {verify.isPending && <p className="text-xs text-muted-foreground">Checking the code…</p>}
                    </div>
                )}
                {expired ? (
                    <Button type="button" className="w-full" size="lg" onClick={onBack}>Enter your password again</Button>
                ) : useRecovery ? (
                    <Button type="submit" className="w-full" size="lg" disabled={!valid} loading={verify.isPending}>Verify</Button>
                ) : null}
                <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => { setUseRecovery((v) => !v); setValue(""); verify.reset(); }}>
                    {useRecovery ? "Use your authenticator app instead" : "Lost your phone? Use a recovery code"}
                </button>
            </form>
        </AuthCard>
    );
}
