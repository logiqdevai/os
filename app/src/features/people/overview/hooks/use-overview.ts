import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PEOPLE_CONFIG_KEY, PEOPLE_KEY } from "@/features/people/employees/hooks/use-employees";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/overview.services";

export const usePeopleOverview = (enabled = true) => useQuery({ queryKey: [...PEOPLE_KEY, "overview"], queryFn: service.getPeopleOverview, enabled });
export const useCapacity = (params: Record<string, unknown>, enabled = true) =>
    useQuery({ queryKey: [...PEOPLE_KEY, "capacity", params], queryFn: () => service.getCapacity(params), placeholderData: keepPreviousData, enabled });
export const useHrSettings = (enabled = true) => useQuery({ queryKey: [...PEOPLE_CONFIG_KEY, "settings"], queryFn: service.getHrSettings, enabled, staleTime: STALE.config });
/** Autosaved by People → Settings → General, which shows failures in its <SaveStatus /> (no toast). */
export const useUpdateHrSettings = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: service.updateHrSettings,
        meta: { errorToast: false },
        onSuccess: (settings) => qc.setQueryData([...PEOPLE_CONFIG_KEY, "settings"], settings),
        onSettled: () => qc.invalidateQueries({ queryKey: PEOPLE_KEY }),
    });
};
