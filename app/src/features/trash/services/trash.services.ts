import axiosInstance from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { AppTrashSettings, EmptyTrashResult, TrashListParams, TrashListResponse, TrashModule, TrashSettings, UpdateAppTrashSettingsDto } from "../interfaces/trash.interfaces";

const R = () => ApiRoutes.trash;

export const getTrash = async (params: TrashListParams): Promise<TrashListResponse> => (await axiosInstance.get(R().list, { params })).data;
export const restoreTrashItem = async ({ type, id }: { type: string; id: string }) => (await axiosInstance.post(R().restore(type, id))).data;
export const purgeTrashItem = async ({ type, id }: { type: string; id: string }) => (await axiosInstance.delete(R().item(type, id))).data;
export const emptyTrash = async (body: { module: TrashModule; type?: string }): Promise<EmptyTrashResult> => (await axiosInstance.post(R().empty, body)).data;

export const getTrashSettings = async (): Promise<TrashSettings> => (await axiosInstance.get(R().settings)).data;
export const updateTrashDefault = async (retention_days: number | null): Promise<TrashSettings> => (await axiosInstance.put(R().settings, { retention_days })).data;
export const updateAppTrashSettings = async ({ module, ...body }: UpdateAppTrashSettingsDto): Promise<AppTrashSettings> => (await axiosInstance.put(R().appSettings(module), body)).data;
