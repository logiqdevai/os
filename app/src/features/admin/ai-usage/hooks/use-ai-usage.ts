import { keepPreviousData, useQuery } from "@tanstack/react-query";
import * as service from "../services/ai-usage.services";

const KEY = ["admin", "ai-usage"] as const;

/** Statistics for the period and filters. Refreshes every minute while the tab is visible (TanStack pauses background tabs). */
export const useAiUsageOverview = (params: Record<string, unknown>) =>
    useQuery({ queryKey: [...KEY, "overview", params], queryFn: () => service.getAiUsageOverview(params), placeholderData: keepPreviousData, refetchInterval: 60_000 });

/** One page of AI calls; page 1 refreshes every 30 s (new calls arrive there). */
export const useAiUsageEvents = (params: Record<string, unknown>) =>
    useQuery({ queryKey: [...KEY, "events", params], queryFn: () => service.getAiUsageEvents(params), placeholderData: keepPreviousData, refetchInterval: Number(params.page ?? 1) > 1 ? false : 30_000 });
