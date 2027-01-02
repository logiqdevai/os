import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type FC, useEffect, useState } from "react";
import { toast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { useAuthStore } from "@/stores/auth";

interface QueryProviderProps {
    children: React.ReactNode;
}

/**
 * Mutation feedback (Linear-style): success is shown by the UI itself (optimistic updates, "Saved" indicators),
 * never by a toast. Every failed mutation shows ONE error toast here, so components must not toast errors themselves.
 *
 * Per query, via `meta`: `live: false` keeps it out of the live refresh (hooks/use-live-data).
 * Per mutation, via `meta`:
 *   - `errorTitle`: toast title (default "Something went wrong"); the API message is the description.
 *   - `errorToast: false`: the component shows the error inline (form field errors, autosave status) instead.
 */
declare module "@tanstack/react-query" {
    interface Register {
        mutationMeta: { errorTitle?: string; errorToast?: boolean };
        /** `live: false`: not refetched when the organization's data changes (hooks/use-live-data). */
        queryMeta: { live?: boolean };
    }
}

/** Root of the session query (kept inline to avoid a provider → feature import cycle; see features/session). */
const SESSION_ROOT = "session";
/** Client-only caches (messages still being sent: `support-outbox`, `portal-outbox`, `comm-thread-outbox`) hold no server data. */
const isLocalOnly = (root: unknown) => typeof root === "string" && root.endsWith("-outbox");

/**
 * Cache isolation between people and organizations. Every query key is organization-agnostic (the organization travels
 * in the `X-Organization-Id` header), so the whole cache is dropped the moment the signed-in person or the active
 * organization changes: sign in, sign out, switch or create an organization, accept an invitation, or the API reporting
 * the organization gone. The store notifies synchronously inside `set()`, so the cache is empty before React renders the
 * next screen: no data of the previous person or organization is ever shown, even for a frame.
 */
function useClearCacheOnIdentityChange(queryClient: QueryClient) {
    useEffect(
        () =>
            useAuthStore.subscribe((state, prev) => {
                if (state.access_token === prev.access_token && state.organization_id === prev.organization_id) return;
                void queryClient.cancelQueries();
                queryClient.clear();
            }),
        [queryClient],
    );
}

/**
 * Losing a permission or a module hides its cached data at once: when a session refresh drops any permission key or
 * module, every other query is reset (cached data removed, screens on view refetch and get the API's 403/404).
 * Gaining access needs nothing — the newly visible screens fetch on mount.
 */
function useResetCacheOnAccessLoss(queryClient: QueryClient) {
    useEffect(() => {
        let last: { org: unknown; access: Set<string> } | null = null;
        return queryClient.getQueryCache().subscribe((event) => {
            if (event.type !== "updated" || event.action.type !== "success" || event.query.queryKey[0] !== SESSION_ROOT) return;
            const data = event.query.state.data as { permissions?: string[]; modules?: string[] } | undefined;
            if (!data?.permissions) return;
            const org = event.query.queryKey[1];
            const access = new Set([...data.permissions, ...(data.modules ?? []).map((m) => `module:${m}`)]);
            const prev = last;
            last = { org, access };
            if (!prev || prev.org !== org) return; // first load, or a new organization (already cleared)
            for (const key of prev.access) {
                if (!access.has(key)) {
                    void queryClient.resetQueries({ predicate: (q) => q.queryKey[0] !== SESSION_ROOT && !isLocalOnly(q.queryKey[0]) });
                    return;
                }
            }
        });
    }, [queryClient]);
}

const QueryProvider: FC<QueryProviderProps> = ({ children }) => {
    const [queryClient] = useState(
        () =>
            new QueryClient({
                defaultOptions: {
                    queries: {
                        // Records and lists stay `staleTime: 0` (other users, the REST API and MCP change them); slow-changing
                        // configuration uses `STALE` from lib/query/stale. Polling never runs in a background tab.
                        refetchOnWindowFocus: false,
                        refetchIntervalInBackground: false,
                        // A 4xx answer (not found, forbidden, invalid id) will not change on retry: retry only network errors and 5xx.
                        retry: (failureCount, error) => {
                            const status = (error as { response?: { status?: number } })?.response?.status;
                            return failureCount < 2 && (status === undefined || status >= 500);
                        },
                    },
                },
                mutationCache: new MutationCache({
                    onError: (error, _variables, _context, mutation) => {
                        if (mutation.meta?.errorToast === false) return;
                        toast({ variant: "destructive", title: mutation.meta?.errorTitle ?? "Something went wrong", description: getApiErrorMessage(error) });
                    },
                }),
            }),
    );
    useClearCacheOnIdentityChange(queryClient);
    useResetCacheOnAccessLoss(queryClient);
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
};

export default QueryProvider;
