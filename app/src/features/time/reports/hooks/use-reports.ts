import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { TIME_KEY } from "@/features/time/settings/hooks/use-time-settings";
import type { ReportFilters } from "../interfaces/reports.interfaces";
import * as service from "../services/reports.services";

const KEY = [...TIME_KEY, "reports"] as const;

export const useSummaryReport = (params: ReportFilters, enabled = true) =>
    useQuery({ queryKey: [...KEY, "summary", params], queryFn: () => service.getSummaryReport(params), placeholderData: keepPreviousData, enabled });
export const useUtilizationReport = (params: ReportFilters, enabled = true) =>
    useQuery({ queryKey: [...KEY, "utilization", params], queryFn: () => service.getUtilizationReport(params), placeholderData: keepPreviousData, enabled });
export const useUnbilled = (params: Record<string, unknown>) =>
    useQuery({ queryKey: [...KEY, "unbilled", params], queryFn: () => service.getUnbilled(params), placeholderData: keepPreviousData });
/** Ready-to-invoice entries one by one (pick individual entries for an invoice). */
export const useUnbilledEntries = (params: Record<string, unknown>, enabled = true) =>
    useQuery({ queryKey: [...KEY, "unbilled-entries", params], queryFn: () => service.getUnbilledEntries(params), enabled });
/** The browser download is the visible result; only a failure toasts (globally). */
export const useDownloadTimeCsv = () => useMutation({ mutationFn: service.downloadTimeCsv, meta: { errorTitle: "Could not export the CSV" } });
