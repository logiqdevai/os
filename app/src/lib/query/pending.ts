import { useMutationState, type MutationKey } from "@tanstack/react-query";

/**
 * Row-level pending state for row actions (Resend, Retry…): the ids a keyed mutation is still running for, so the
 * clicked row shows a spinner and is disabled while the other rows stay usable — even with several requests at once.
 * Give the mutation a `mutationKey`, expose a hook next to it, then in the row:
 *
 *   export const useResendingInvitationIds = () => usePendingIds(RESEND_INVITATION_KEY);
 *   <Button size="icon-sm" loading={resending.has(i.id)} onClick={() => resend.mutate(i.id)}><RotateCw /></Button>
 *
 * `idOf` maps the mutation variables to the row id (default: the variables are the id).
 */
export function usePendingIds<TVars = string>(mutationKey: MutationKey, idOf: (vars: TVars) => string = (v) => v as unknown as string): Set<string> {
    const ids = useMutationState({ filters: { mutationKey, status: "pending" }, select: (m) => idOf(m.state.variables as TVars) });
    return new Set(ids);
}
