import axiosInstance from "@/config/api/axios";
import { BoardExtensionsApiRoutes as R } from "@/config/api/modules/board-extensions.routes";
import type {
    BoardPlugin, BoardPluginList, BoardPluginPlacement, BoardPluginRunDto, BoardPluginRunResult, BoardPluginStarter, CreateBoardPluginDto,
    FigmaConnectionStatus, FigmaImportDto, FigmaImportResult, ScriptRunDto, ScriptRunResult, UpdateBoardPluginDto,
} from "../interfaces/board-extensions.interfaces";

/** A failure becomes a readable Error carrying the API's status, code and body (e.g. `figma_not_connected`). */
async function call<T>(run: () => Promise<{ data: T }>, fallback: string): Promise<T> {
    try {
        return (await run()).data;
    } catch (error) {
        const e = error as { response?: { status?: number; data?: { message?: string; code?: string } } };
        const err = new Error(e.response?.data?.message ?? fallback) as Error & { status?: number; code?: string; data?: unknown };
        err.status = e.response?.status;
        err.code = e.response?.data?.code;
        err.data = e.response?.data;
        throw err;
    }
}

// Figma REST import (21 §8)
export const getFigmaStatus = () => call<FigmaConnectionStatus>(() => axiosInstance.get(R.figmaStatus), "Could not check the Figma connection");
export const importFromFigma = (dto: FigmaImportDto) => call<FigmaImportResult>(() => axiosInstance.post(R.figmaImport, dto, { timeout: 300_000 }), "Could not import the Figma file");

// Scripts (21 §8, §24)
export const runBoardScript = ({ boardId, ...dto }: ScriptRunDto & { boardId: string }) =>
    call<ScriptRunResult>(() => axiosInstance.post(R.runScript(boardId), dto, { timeout: 90_000 }), "Could not run the script");

// Organization plugins (21 §28)
export const getBoardPlugins = (params: { enabled?: boolean; placement?: BoardPluginPlacement } = {}) =>
    call<BoardPluginList>(() => axiosInstance.get(R.plugins, { params }), "Could not load plugins");
export const getBoardPlugin = (pluginId: string) => call<BoardPlugin>(() => axiosInstance.get(R.plugin(pluginId)), "Could not load the plugin");
export const getBoardPluginStarters = () => call<BoardPluginStarter[]>(() => axiosInstance.get(R.pluginStarters), "Could not load starter plugins");
export const installBoardPluginStarter = (dto: { key: string; name?: string }) => call<BoardPlugin>(() => axiosInstance.post(R.pluginStarterInstall, dto), "Could not install the plugin");
export const createBoardPlugin = (dto: CreateBoardPluginDto) => call<BoardPlugin>(() => axiosInstance.post(R.plugins, dto), "Could not create the plugin");
export const updateBoardPlugin = ({ pluginId, ...dto }: UpdateBoardPluginDto & { pluginId: string }) =>
    call<BoardPlugin>(() => axiosInstance.patch(R.plugin(pluginId), dto), "Could not save the plugin");
export const deleteBoardPlugin = (pluginId: string) => call<{ id: string }>(() => axiosInstance.delete(R.plugin(pluginId)), "Could not delete the plugin");
export const runBoardPlugin = ({ boardId, pluginId, ...dto }: BoardPluginRunDto & { boardId: string; pluginId: string }) =>
    call<BoardPluginRunResult>(() => axiosInstance.post(R.runPlugin(boardId, pluginId), dto, { timeout: 90_000 }), "Could not run the plugin");
