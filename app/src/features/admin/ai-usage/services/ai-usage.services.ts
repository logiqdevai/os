import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { AiUsageEventList, AiUsageOverview } from "../interfaces/ai-usage.interfaces";

const R = ApiRoutes.admin.aiUsage;

export const getAiUsageOverview = async (params: Record<string, unknown>): Promise<AiUsageOverview> => (await axiosInstance.get(R.overview, { params })).data;
export const getAiUsageEvents = async (params: Record<string, unknown>): Promise<AiUsageEventList> => (await axiosInstance.get(R.events, { params })).data;
