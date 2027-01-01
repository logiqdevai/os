import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { clearAllUnlockedKeys } from "@/lib/e2ee/key-store";
import { useNavigate } from "react-router-dom";
import { isLoggedIn, useAuthStore } from "@/stores/auth";
import * as service from "../services/session.services";
import { useEntityRemove } from "@/lib/query/optimistic";
import { STALE } from "@/lib/query/stale";
import { toast } from "@/hooks/use-toast";
import { getBrowserTimezone, getReportedTimezone, setOrganizationTimezone } from "@/lib/timezone";
import { isMfaChallenge, type AuthResponse, type Session, type SignInResult } from "../interfaces/session.interfaces";
import { Routes } from "@/routes/routes";

export const SESSION_QUERY_KEY = ["session"] as const;

/** Auth and account forms show the API error inline, so the global error toast is skipped. */
const INLINE = { errorToast: false } as const;

/** The signed-in person's session: user, organizations, active organization, effective permissions, enabled modules. */
export function useSession() {
    const auth = useAuthStore();
    return useQuery({
        queryKey: [...SESSION_QUERY_KEY, auth.organization_id],
        queryFn: service.getSession,
        enabled: isLoggedIn(auth),
        staleTime: STALE.session,
        refetchOnWindowFocus: true,
    });
}

/*
 * Cache isolation: the QueryProvider drops the whole query cache whenever the access token or the active organization
 * changes (see `useClearCacheOnIdentityChange`), so sign in / sign out / switch / create organization only update the
 * auth store here — no previous person's or organization's data can survive the change.
 */

/** Read the cached session (null before it loads). */
export function useSessionData(): Session | null {
    const { data } = useSession();
    return data ?? null;
}

function useStoreCredentials() {
    const setCredentials = useAuthStore((s) => s.setCredentials);
    const setOrganization = useAuthStore((s) => s.setOrganization);
    return (res: AuthResponse) => {
        setOrganization(res.user.default_organization_id ?? null);
        setCredentials({ access_token: res.access_token, expires_in: res.expires_in });
    };
}

/** Password step. Stores the session unless the account uses MFA (then the caller shows the code step). */
export function useSignIn() {
    const store = useStoreCredentials();
    return useMutation({ mutationFn: service.signIn, meta: INLINE, onSuccess: (res: SignInResult) => { if (!isMfaChallenge(res)) store(res); } });
}

/** "Sign in with SSO": find the identity provider for an email (the page then opens its start URL). */
export function useDiscoverSso() {
    return useMutation({ mutationFn: service.discoverSso, meta: INLINE });
}

/** Back from the identity provider: trade the single-use token for the session (or the MFA step). */
export function useExchangeSsoToken() {
    const store = useStoreCredentials();
    return useMutation({ mutationFn: service.exchangeSsoToken, meta: INLINE, onSuccess: (res) => { if (!isMfaChallenge(res)) store(res); } });
}

/** Second sign-in step: code or recovery code → session. */
export function useVerifyMfa() {
    const store = useStoreCredentials();
    return useMutation({ mutationFn: service.verifyMfa, meta: INLINE, onSuccess: store });
}

export function useSignUp() {
    const store = useStoreCredentials();
    return useMutation({ mutationFn: service.signUp, meta: INLINE, onSuccess: store });
}

export function useForgotPassword() {
    return useMutation({ mutationFn: service.forgotPassword, meta: INLINE });
}

export function useResetPassword() {
    return useMutation({ mutationFn: service.resetPassword, meta: INLINE });
}

/**
 * Signs out, then opens `redirectTo` (sign in by default; the invite page passes itself to continue with the invitation).
 * A session signed in with SSO comes back with `sso_logout_url`: the browser goes to the identity provider so it ends
 * its session too (single logout), and the provider returns to the sign-in page.
 */
export function useLogout(redirectTo: string = Routes.auth.signIn) {
    const clear = useAuthStore((s) => s.clear);
    const navigate = useNavigate();
    return useMutation({
        mutationFn: service.logout,
        meta: { errorToast: false }, // signs out locally either way
        onSettled: (data) => {
            void clearAllUnlockedKeys(); // 12 §56 — unlocked encryption keys never outlive the session on this device
            clear(); // empties the query cache (QueryProvider)
            if (data?.sso_logout_url) window.location.assign(data.sso_logout_url);
            else navigate(redirectTo, { replace: true });
        },
    });
}

export function useSwitchOrganization() {
    const setOrganization = useAuthStore((s) => s.setOrganization);
    const navigate = useNavigate();
    return useMutation({
        mutationFn: service.switchOrganization,
        meta: { errorTitle: "Could not switch organization" },
        onSuccess: (session) => {
            setOrganization(session.active_organization?.id ?? null);
            navigate("/", { replace: true });
        },
    });
}

export function useCreateOrganization() {
    const setOrganization = useAuthStore((s) => s.setOrganization);
    return useMutation({
        mutationFn: service.createOrganization,
        meta: { errorTitle: "Could not create the organization" },
        onSuccess: (session) => {
            setOrganization(session.active_organization?.id ?? null);
        },
    });
}

/** Where a signed-out invitee continues: sign in when the invited email has an account, otherwise create one. */
export const invitationAuthPath = (token: string, hasAccount: boolean) => `/auth/${hasAccount ? "sign-in" : "sign-up"}?invitation=${encodeURIComponent(token)}`;

export function useInvitation(token: string | null) {
    return useQuery({ queryKey: ["invitation", token], queryFn: () => service.getInvitation(token as string), enabled: !!token, retry: false });
}

export function useAcceptInvitation() {
    const queryClient = useQueryClient();
    return useMutation({ mutationFn: service.acceptInvitation, meta: INLINE, onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY }) });
}

/** Own profile; autosaved by Settings → Profile, which shows failures in its <SaveStatus /> (no toast). */
export function useUpdateProfile() {
    const queryClient = useQueryClient();
    return useMutation({ mutationFn: service.updateProfile, meta: INLINE, onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY }) });
}

/**
 * Saves the browser timezone on the account the first time it has none (accounts created before sign-up captured it)
 * and corrects one saved from a shared Windows zone (see lib/timezone),
 * so calendars, availability and reminders use the person's real zone instead of a guess.
 */
export function useSaveBrowserTimezone(session: Session | undefined) {
    const update = useUpdateProfile();
    const userId = session?.user.id;
    const saved = session?.user.timezone ?? null;
    const orgZone = session?.active_organization?.default_timezone;
    useEffect(() => {
        setOrganizationTimezone(orgZone);
        if (!session) return;
        const zone = getBrowserTimezone();
        // Save it the first time, and correct a zone saved straight from the browser report when a better city with the
        // same clock is known (Windows reports Athens as Europe/Bucharest). A zone the person picked themselves is kept.
        const correctable = saved === getReportedTimezone() && zone !== saved;
        if (zone && (!saved || correctable)) update.mutate({ timezone: zone });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, saved, orgZone]);
}

export function useChangePassword() {
    return useMutation({ mutationFn: service.changePassword, meta: INLINE });
}

/** Upload or replace own profile photo; the session (and every avatar reading it) refreshes. */
export function useUploadProfilePhoto() {
    const queryClient = useQueryClient();
    return useMutation({ mutationFn: service.uploadProfilePhoto, meta: { errorTitle: "Could not upload the photo" }, onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY }) });
}

export function useRemoveProfilePhoto() {
    const queryClient = useQueryClient();
    return useMutation({ mutationFn: service.removeProfilePhoto, meta: { errorTitle: "Could not remove the photo" }, onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY }) });
}

/** Save own appearance for the active organization and write it into the cached session. */
export function useUpdateAppearance() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: service.updateAppearance,
        meta: { errorTitle: "Could not save your appearance" },
        onSuccess: (appearance) => queryClient.setQueriesData<Session>({ queryKey: SESSION_QUERY_KEY }, (s) => (s && s.active_organization?.id === appearance.organization_id ? { ...s, appearance } : s)),
    });
}

/**
 * Save own preferences (sidebar favorites). Optimistic: the cached session changes at once and rolls back on failure,
 * so starring or reordering a favorite feels instant.
 */
export function useUpdatePreferences() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: service.updatePreferences,
        meta: { errorTitle: "Could not save your favorites" },
        onMutate: async (dto) => {
            await queryClient.cancelQueries({ queryKey: SESSION_QUERY_KEY });
            const previous = queryClient.getQueriesData<Session>({ queryKey: SESSION_QUERY_KEY });
            queryClient.setQueriesData<Session>({ queryKey: SESSION_QUERY_KEY }, (s) => (s ? { ...s, preferences: { ...s.preferences, ...dto } } : s));
            return { previous };
        },
        onError: (_e, _dto, context) => context?.previous.forEach(([key, data]) => queryClient.setQueryData(key, data)),
        onSuccess: (preferences) => queryClient.setQueriesData<Session>({ queryKey: SESSION_QUERY_KEY }, (s) => (s ? { ...s, preferences } : s)),
    });
}

export function useMySessions() {
    return useQuery({ queryKey: ["my-sessions"], queryFn: service.getMySessions });
}

/** Optimistic: the session row disappears at once and comes back if the API refuses. */
export function useRevokeMySession() {
    return useEntityRemove({ root: ["my-sessions"], mutationFn: service.revokeMySession, meta: { errorTitle: "Could not end the session" } });
}

export const MFA_QUERY_KEY = ["my-mfa"] as const;

export function useMfaStatus() {
    return useQuery({ queryKey: MFA_QUERY_KEY, queryFn: service.getMfaStatus });
}

export function useStartTotpSetup() {
    return useMutation({ mutationFn: service.startTotpSetup, meta: INLINE });
}

/** Refreshes the session too: the enrolment gate opens as soon as MFA is on. */
function useMfaMutation<TVars, TData>(fn: (v: TVars) => Promise<TData>) {
    const refresh = useRefreshMfa();
    return useMutation({ mutationFn: fn, meta: INLINE, onSuccess: refresh });
}

/** Refetch MFA status and the session (which carries `mfa.enrollment_required`). */
export function useRefreshMfa() {
    const queryClient = useQueryClient();
    return () =>
        Promise.all([queryClient.invalidateQueries({ queryKey: MFA_QUERY_KEY }), queryClient.invalidateQueries({ queryKey: SESSION_QUERY_KEY })]);
}

/**
 * No refresh on success: the fresh status ("on") would replace the enrolment screen, and on /mfa-setup the session
 * would redirect away, before the person has saved the recovery codes. MfaEnrollment refreshes when they click Done.
 */
export const useConfirmTotpSetup = () => useMutation({ mutationFn: service.confirmTotpSetup, meta: INLINE });
export const useRegenerateRecoveryCodes = () => useMfaMutation(service.regenerateRecoveryCodes);
export const useDisableMfa = () => useMfaMutation(service.disableMfa);

/** What deleting the signed-in account does to each organization (01 §127). Loaded when the delete dialog opens. */
export function useAccountDeletionPreview(enabled: boolean) {
    return useQuery({ queryKey: ["account-deletion-preview"], queryFn: service.getAccountDeletionPreview, enabled, staleTime: 0 });
}

/** Deletes the signed-in account, then signs out on this device and goes to sign-in. */
export function useDeleteAccount() {
    const clear = useAuthStore((s) => s.clear);
    const navigate = useNavigate();
    return useMutation({
        mutationFn: service.deleteAccount,
        meta: { errorTitle: "Could not delete your account" },
        onSuccess: () => {
            void clearAllUnlockedKeys();
            clear();
            toast({ title: "Your account is deleted", description: "Thank you for using Logiqdev OS." });
            navigate(Routes.auth.signIn, { replace: true });
        },
    });
}
