import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { crmKeys } from "@/features/crm/common/hooks/use-crm-invalidate";
import * as service from "../services/insights.services";

export const useCrmDashboard = (params: Record<string, unknown>) =>
    useQuery({ queryKey: [...crmKeys.dashboard, params], queryFn: () => service.getCrmDashboard(params), placeholderData: keepPreviousData });
export const useCrmForecast = (params: Record<string, unknown>) =>
    useQuery({ queryKey: [...crmKeys.forecast, params], queryFn: () => service.getCrmForecast(params), placeholderData: keepPreviousData });
