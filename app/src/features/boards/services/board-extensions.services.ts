import axiosInstance from "@/config/api/axios";
import { BoardExtensionsApiRoutes as R } from "@/config/api/modules/board-extensions.routes";
import type {
    BoardPlugin, BoardPluginList, BoardPluginPlacement, BoardPluginRunDto, BoardPluginRunResult, BoardPluginStarter, CreateBoardPluginDto,
    FigmaConnectionStatus, FigmaImportDto, FigmaImportResult, ScriptRunDto, ScriptRunResult, UpdateBoardPluginDto,
} from "../interfaces/board-extensions.interfaces";
import { boardsRequest } from "./boards-request";

// Figma REST import (21 §8)
export const getFigmaStatus = () => boardsRequest<FigmaConnectionStatus>(() => axiosInstance.get(R.figmaStatus), "Could not check the Figma connection");
export const importFromFigma = (dto: FigmaImportDto) => boardsRequest<FigmaImportResult>(() => axiosInstance.post(R.figmaImport, dto, { timeout: 300_000 }), "Could not import the Figma file");

// Scripts (21 §8, §24)
export const runBoardScript = ({ boardId, ...dto }: ScriptRunDto & { boardId: string }) =>
    boardsRequest<ScriptRunResult>(() => axiosInstance.post(R.runScript(boardId), dto, { timeout: 90_000 }), "Could not run the script");

// Organization plugins (21 §28)
export const getBoardPlugins = (params: { enabled?: boolean; placement?: BoardPluginPlacement } = {}) =>
    boardsRequest<BoardPluginList>(() => axiosInstance.get(R.plugins, { params }), "Could not load plugins");
export const getBoardPlugin = (pluginId: string) => boardsRequest<BoardPlugin>(() => axiosInstance.get(R.plugin(pluginId)), "Could not load the plugin");
export const getBoardPluginStarters = () => boardsRequest<BoardPluginStarter[]>(() => axiosInstance.get(R.pluginStarters), "Could not load starter plugins");
export const installBoardPluginStarter = (dto: { key: string; name?: string }) => boardsRequest<BoardPlugin>(() => axiosInstance.post(R.pluginStarterInstall, dto), "Could not install the plugin");
export const createBoardPlugin = (dto: CreateBoardPluginDto) => boardsRequest<BoardPlugin>(() => axiosInstance.post(R.plugins, dto), "Could not create the plugin");
export const updateBoardPlugin = ({ pluginId, ...dto }: UpdateBoardPluginDto & { pluginId: string }) =>
    boardsRequest<BoardPlugin>(() => axiosInstance.patch(R.plugin(pluginId), dto), "Could not save the plugin");
export const deleteBoardPlugin = (pluginId: string) => boardsRequest<{ id: string }>(() => axiosInstance.delete(R.plugin(pluginId)), "Could not delete the plugin");
export const runBoardPlugin = ({ boardId, pluginId, ...dto }: BoardPluginRunDto & { boardId: string; pluginId: string }) =>
    boardsRequest<BoardPluginRunResult>(() => axiosInstance.post(R.runPlugin(boardId, pluginId), dto, { timeout: 90_000 }), "Could not run the plugin");
