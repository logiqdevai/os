import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { invitationAuthPath, useInvitation, useSignIn, useVerifyMfa } from "@/features/session/hooks/use-session";
import { isMfaChallenge, type AuthResponse, type MfaChallenge } from "@/features/session/interfaces/session.interfaces";
import { signInSchema, type SignInFormValues } from "@/features/session/validation-schemas/session.schema";
import { getApiErrorMessage } from "@/lib/api-error";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { toast } from "@/hooks/use-toast";
import { ListSkeleton } from "@/components/ui/states";
import { AuthCard, FieldError } from "../../components/auth-card";

const safeNext = (next: string | null) => (next && next.startsWith("/") ? next : "/home");

/**
 * Sign in — /auth/sign-in. Password first; accounts with MFA then enter a code or a recovery code (01 §74).
 * `?reason=idle` explains a sign-out after the organization's idle timeout (01 §73).
 * `?invitation=<token>` (from /auth/invite/:token when the invited email has an account): the email is the invited one
 * and cannot be changed; after signing in the person returns to the invitation to accept it.
 * @api POST /auth/email/login → session | { mfa_required, mfa_token } · POST /auth/mfa/verify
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
    const next = invitationToken ? `/auth/invite/${encodeURIComponent(invitationToken)}` : params.get("next");
    const idle = params.get("reason") === "idle";
    const passwordReset = params.get("reason") === "password-reset";

    const enter = (res: AuthResponse) => {
        // Not a success message: only warn when the user is about to run out of recovery codes.
        if (typeof res.recovery_codes_remaining === "number" && res.recovery_codes_remaining <= 2) {
            toast({
                variant: "destructive",
                title: `Only ${res.recovery_codes_remaining} recovery code${res.recovery_codes_remaining === 1 ? "" : "s"} left`,
                description: "Create new codes in Settings → Two-step verification.",
            });
        }
        navigate(res.mfa_enrollment_required ? `/mfa-setup?next=${encodeURIComponent(safeNext(next))}` : safeNext(next), { replace: true });
    };

    const submit = form.handleSubmit((values) =>
        signIn.mutate(values, { onSuccess: (res) => (isMfaChallenge(res) ? setChallenge(res) : enter(res)) })
    );

    if (challenge) return <MfaStep challenge={challenge} onBack={() => { setChallenge(null); form.setValue("password", ""); }} onSignedIn={enter} />;
    if (invitationToken && invitation.isLoading) return <ListSkeleton rows={3} />;
    // The invitation decides the page: an invited email without an account signs up instead (the invite page shows other states).
    if (invitationToken && (!invitation.data || invitation.data.status !== "PENDING")) return <Navigate to={`/auth/invite/${encodeURIComponent(invitationToken)}`} replace />;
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
                        <Link to={`/auth/sign-up${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-foreground hover:underline">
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
                        <Link to="/auth/forgot-password" className="text-xs text-muted-foreground hover:text-foreground">
                            Forgot password?
                        </Link>
                    </div>
                    <PasswordInput id="password" autoComplete="current-password" autoFocus={!!inv} {...form.register("password")} />
                    <FieldError message={form.formState.errors.password?.message} />
                </div>
                <Button type="submit" className="w-full" size="lg" loading={signIn.isPending}>
                    Sign in
                </Button>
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

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!valid) return;
        verify.mutate(
            { mfa_token: challenge.mfa_token, ...(useRecovery ? { recovery_code: value.trim() } : { code: value }) },
            { onSuccess: onSignedIn, onError: () => setValue("") }
        );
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
                <div className="space-y-1.5">
                    <Label htmlFor="mfa-code">{useRecovery ? "Recovery code" : "Code"}</Label>
                    <Input
                        id="mfa-code"
                        autoFocus
                        autoComplete="one-time-code"
                        inputMode={useRecovery ? "text" : "numeric"}
                        placeholder={useRecovery ? "abcde-fghjk" : "123456"}
                        className="font-mono text-base tracking-[0.3em]"
                        value={value}
                        disabled={expired}
                        onChange={(e) => setValue(useRecovery ? e.target.value.slice(0, 24) : e.target.value.replace(/\D/g, "").slice(0, 6))}
                    />
                </div>
                {expired ? (
                    <Button type="button" className="w-full" size="lg" onClick={onBack}>Enter your password again</Button>
                ) : (
                    <Button type="submit" className="w-full" size="lg" disabled={!valid} loading={verify.isPending}>Verify</Button>
                )}
                <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => { setUseRecovery((v) => !v); setValue(""); verify.reset(); }}>
                    {useRecovery ? "Use your authenticator app instead" : "Lost your phone? Use a recovery code"}
                </button>
            </form>
        </AuthCard>
    );
}
