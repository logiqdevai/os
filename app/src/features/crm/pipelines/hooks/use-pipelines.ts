import { useQuery } from "@tanstack/react-query";
import { CRM_RECORD_KEYS, crmKeys, useCrmMutation, useCrmPatchById } from "@/features/crm/common/hooks/use-crm-invalidate";
import { STALE } from "@/lib/query/stale";
import { useOptimisticMutation } from "@/lib/query/optimistic";
import type { Pipeline } from "../interfaces/pipelines.interfaces";
import * as service from "../services/pipelines.services";

const KEY = crmKeys.pipelines;
/** Deals, boards and forecasts embed stage names and probabilities, so pipeline writes refresh them too. */
const SCOPE = [KEY, ...CRM_RECORD_KEYS];

export const usePipelines = (enabled = true) => useQuery({ queryKey: [...KEY, "active"], queryFn: () => service.getPipelines(), staleTime: STALE.config, enabled });
/** Settings: every pipeline including archived ones (needs crm.pipelines.manage). */
export const useAllPipelines = () => useQuery({ queryKey: [...KEY, "all-with-archived"], queryFn: () => service.getPipelines({ archived: true }), staleTime: STALE.config });

export const useCreatePipeline = () => useCrmMutation(service.createPipeline, { errorTitle: "Could not create pipeline" }, SCOPE);
/** Optimistic; making one pipeline the default clears the flag on the others at once. */
export const useUpdatePipeline = () =>
    useOptimisticMutation({
        roots: [KEY],
        alsoInvalidate: CRM_RECORD_KEYS,
        meta: { errorTitle: "Could not update pipeline" },
        mutationFn: service.updatePipeline,
        apply: (qc, { id, ...body }) =>
            qc.setQueriesData<Pipeline[]>({ queryKey: KEY }, (d) =>
                d?.map((p) => (p.id === id ? { ...p, ...body } : body.is_default ? { ...p, is_default: false } : p)),
            ),
    });
export const useReplaceStages = () => useCrmMutation(service.replaceStages, { errorTitle: "Could not save stages" }, SCOPE);
/** Optimistic: the pipeline moves to / out of the archived list at once (rolls back on a conflict such as open deals). */
export const useArchivePipeline = () => useCrmPatchById(KEY, service.archivePipeline, () => ({ archived_at: new Date().toISOString() }), { errorTitle: "Could not archive pipeline" }, SCOPE);
export const useRestorePipeline = () => useCrmPatchById(KEY, service.restorePipeline, () => ({ archived_at: null }), { errorTitle: "Could not restore pipeline" }, SCOPE);
