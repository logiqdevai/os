import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { ApiOperation, ApiReferenceNav } from "../interfaces/api-reference.interfaces";

const R = ApiRoutes.apiReference;

export const getApiReferenceNav = async (): Promise<ApiReferenceNav> => (await axiosInstance.get(R.nav)).data;
export const getApiOperation = async (tag: string, slug: string): Promise<ApiOperation> => (await axiosInstance.get(R.operation(tag, slug))).data;
