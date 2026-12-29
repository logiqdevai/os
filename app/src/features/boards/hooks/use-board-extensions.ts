import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { STALE } from "@/lib/query/stale";
import * as service from "../services/board-extensions.services";
import type { BoardPluginPlacement } from "../interfaces/board-extensions.interfaces";
import { BOARDS_KEY } from "./use-boards";

/** 21 §8, §28 — Figma import, scripts and organization plugins. */
export const pluginsKey = [...BOARDS_KEY, "plugins"] as const;

// Figma REST import
export const useFigmaStatus = (enabled = true) => useQuery({ queryKey: [...BOARDS_KEY, "figma-status"], queryFn: service.getFigmaStatus, enabled, staleTime: STALE.config });
/** Errors are not toasted globally: the dialog shows them inline (e.g. figma_not_connected with a link to Admin → Integrations). */
export const useImportFromFigma = () => {
    const qc = useQueryClient();
    return useMutation({ mutationFn: service.importFromFigma, meta: { errorTitle: "Could not import the Figma file", errorToast: false }, onSuccess: () => qc.invalidateQueries({ queryKey: BOARDS_KEY }) });
};

// Scripts — the result (ok / logs / error with line) is shown in the script panel; only transport failures are toasted.
export const useRunBoardScript = () => useMutation({ mutationFn: service.runBoardScript, meta: { errorTitle: "Could not run the script" } });

// Organization plugins
export const useBoardPlugins = (params: { enabled?: boolean; placement?: BoardPluginPlacement } = {}, enabled = true) =>
    useQuery({ queryKey: [...pluginsKey, "list", params], queryFn: () => service.getBoardPlugins(params), enabled, staleTime: STALE.config });
export const useBoardPlugin = (pluginId: string | undefined) => useQuery({ queryKey: [...pluginsKey, "detail", pluginId], queryFn: () => service.getBoardPlugin(pluginId as string), enabled: !!pluginId });
export const useBoardPluginStarters = (enabled = true) => useQuery({ queryKey: [...pluginsKey, "starters"], queryFn: service.getBoardPluginStarters, enabled, staleTime: STALE.config });

function pluginMutation<TVars, TData>(fn: (v: TVars) => Promise<TData>, errorTitle: string) {
    return () => {
        const qc = useQueryClient();
        return useMutation({ mutationFn: fn, meta: { errorTitle }, onSettled: () => qc.invalidateQueries({ queryKey: pluginsKey }) });
    };
}
export const useInstallBoardPluginStarter = pluginMutation(service.installBoardPluginStarter, "Could not install the plugin");
export const useCreateBoardPlugin = pluginMutation(service.createBoardPlugin, "Could not create the plugin");
export const useUpdateBoardPlugin = pluginMutation(service.updateBoardPlugin, "Could not save the plugin");
export const useDeleteBoardPlugin = pluginMutation(service.deleteBoardPlugin, "Could not delete the plugin");
export const useRunBoardPlugin = () => useMutation({ mutationFn: service.runBoardPlugin, meta: { errorTitle: "Could not run the plugin" } });
