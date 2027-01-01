import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { crmKeys } from "@/features/crm/common/hooks/use-crm-invalidate";
import type { ReportKey, ReportParams } from "../interfaces/reports.interfaces";
import * as service from "../services/reports.services";

export const useCrmReport = <K extends ReportKey>(key: K, params: ReportParams) =>
    useQuery({ queryKey: [...crmKeys.reports, key, params], queryFn: () => service.getReport(key, params), placeholderData: keepPreviousData });
export const useExportReport = () => useMutation({ mutationFn: service.exportReport, meta: { errorTitle: "Could not export" } });
