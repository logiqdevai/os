import { useQuery } from "@tanstack/react-query";
import { crmKeys, useCrmMutation, useCrmRemove, useCrmUpdate } from "@/features/crm/common/hooks/use-crm-invalidate";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/saved-views.services";
import type { ErrorToastMeta } from "@/lib/query/mutation-meta";

const KEY = crmKeys.savedViews;
const OWN = [KEY];

export const useSavedViews = (entity_type: string) => useQuery({ queryKey: [...KEY, entity_type], queryFn: () => service.getSavedViews(entity_type), staleTime: STALE.config });
export const useTeamOptions = (enabled: boolean) => useQuery({ queryKey: [...KEY, "teams"], queryFn: service.getTeamOptions, staleTime: STALE.options, enabled });

export const useCreateSavedView = (meta: ErrorToastMeta = { errorTitle: "Could not save view" }) => useCrmMutation(service.createSavedView, meta, OWN);
/** Optimistic. */
export const useUpdateSavedView = (meta: ErrorToastMeta = { errorTitle: "Could not update view" }) => useCrmUpdate(KEY, service.updateSavedView, meta, OWN);
export const useDeleteSavedView = () => useCrmRemove(KEY, service.deleteSavedView, { errorTitle: "Could not delete view" }, OWN);
