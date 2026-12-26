import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { ApiCall, ApiCallList } from "../interfaces/api-activity.interfaces";

const R = ApiRoutes.admin.apiActivity;

export const getApiCalls = async (params: Record<string, unknown>): Promise<ApiCallList> => (await axiosInstance.get(R.list, { params })).data;
export const confirmApiCall = async (id: string): Promise<{ call: ApiCall; result: unknown }> => (await axiosInstance.post(R.confirm(id))).data;
export const rejectApiCall = async (id: string): Promise<ApiCall> => (await axiosInstance.post(R.reject(id))).data;
