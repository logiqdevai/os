import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";

interface RefreshMutationOptions {
    errorTitle: string;
    /** `false`: the caller shows the failure inline. */
    errorToast?: boolean;
    /** Queries refreshed when the mutation settles. */
    keys: readonly QueryKey[];
    /** Keep the mutation pending until the refreshed data has arrived. */
    awaitRefresh?: boolean;
}

/**
 * Plain (non-optimistic) mutation: refreshes `keys` when it settles. No success toast (the UI shows the result); a failure
 * is toasted once by the global MutationCache with `errorTitle`.
 */
export function useRefreshMutation<TVars, TData>(fn: (vars: TVars) => Promise<TData>, { errorTitle, errorToast = true, keys, awaitRefresh = false }: RefreshMutationOptions) {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: fn,
        meta: { errorTitle, errorToast },
        onSettled: () => {
            const refresh = Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
            return awaitRefresh ? refresh : undefined;
        },
    });
}

/** Factory for features whose plain mutations all refresh the same area and wait for the fresh data. */
export const mutationFor = (key: QueryKey) =>
    <TVars, TData>(fn: (vars: TVars) => Promise<TData>, errorTitle: string, errorToast = true) =>
        () => useRefreshMutation(fn, { errorTitle, errorToast, keys: [key], awaitRefresh: true });
