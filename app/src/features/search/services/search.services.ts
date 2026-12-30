import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { SearchParams, SearchResponse } from "../interfaces/search.interfaces";

export const globalSearch = async ({ q, modules, limit }: SearchParams): Promise<SearchResponse> =>
    (await axiosInstance.get(ApiRoutes.search.find, { params: { q, modules: modules?.length ? modules.join(",") : undefined, limit } })).data;
