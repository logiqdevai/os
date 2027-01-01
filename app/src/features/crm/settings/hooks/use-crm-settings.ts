import { useQuery } from "@tanstack/react-query";
import { CRM_RECORD_KEYS, crmKeys, useCrmMutation } from "@/features/crm/common/hooks/use-crm-invalidate";
import { STALE } from "@/lib/query/stale";
import { reorderById } from "@/features/crm/common/hooks/reorder";
import { useOptimisticMutation } from "@/lib/query/optimistic";
import type { CrmSettings, SettingKind, SettingOption } from "../interfaces/settings.interfaces";
import * as service from "../services/settings.services";

const KEY = crmKeys.settings;
export const SETTING_LIST_KEY: Record<SettingKind, keyof CrmSettings> = { "lead-sources": "lead_sources", "lead-statuses": "lead_statuses", "lifecycle-stages": "lifecycle_stages", "loss-reasons": "loss_reasons", "deal-types": "deal_types" };

/** Active options (pickers). `archived=true` also returns archived ones (settings screen). */
export const useCrmSettings = (archived = false, enabled = true) =>
    useQuery({ queryKey: [...KEY, archived], queryFn: () => service.getCrmSettings(archived), staleTime: STALE.config, enabled });
export const useCrmMembers = (enabled = true) => useQuery({ queryKey: crmKeys.members, queryFn: () => service.getCrmMembers(), staleTime: STALE.options, enabled });

/** Optimistic settings write: `fn` is applied to the option list of `kind` in every cached settings object. */
function useSettingsOptimistic<TVars extends { kind: SettingKind }, TData>(mutationFn: (v: TVars) => Promise<TData>, errorTitle: string, fn: (list: SettingOption[], v: TVars) => SettingOption[]) {
    return useOptimisticMutation<TData, TVars>({
        roots: [KEY],
        // Leads and contacts embed the option rows (status, source, lifecycle stage).
        alsoInvalidate: CRM_RECORD_KEYS,
        meta: { errorTitle },
        mutationFn,
        apply: (qc, v) => qc.setQueriesData<CrmSettings>({ queryKey: KEY }, (d) => (d ? { ...d, [SETTING_LIST_KEY[v.kind]]: fn(d[SETTING_LIST_KEY[v.kind]], v) } : d)),
    });
}

export const useCreateSettingOption = () => useCrmMutation(service.createSettingOption, { errorTitle: "Could not add option" }, [KEY]);
/** Optimistic; making an option the default clears the flag on its siblings. */
export const useUpdateSettingOption = () =>
    useSettingsOptimistic(service.updateSettingOption, "Could not update option", (list, { id, kind: _k, ...body }) =>
        list.map((o) => (o.id === id ? { ...o, ...body } : body.is_default ? { ...o, is_default: false } : o)),
    );
export const useArchiveSettingOption = () =>
    useSettingsOptimistic(service.archiveSettingOption, "Could not archive option", (list, { id, archived }) =>
        list.map((o) => (o.id === id ? { ...o, archived_at: archived ? new Date().toISOString() : null } : o)),
    );
export const useReorderSettingOptions = () => useSettingsOptimistic(service.reorderSettingOptions, "Could not reorder", (list, { ids }) => reorderById(list, ids));
