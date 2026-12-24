import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PROJECTS_KEY } from "@/features/projects/hooks/query-keys";
import { TASKS_KEY } from "@/features/tasks/hooks/query-keys";
import * as service from "../services/home.services";

/**
 * Home reads summaries owned by Tasks and Projects, so its keys live under those modules' roots: every task / project
 * write (which invalidates TASKS_KEY / PROJECTS_KEY) refreshes Home too, and Home shares the favorites cache with the
 * Projects sidebar instead of fetching the same endpoint under its own key.
 */
const homeTasksKey = (...parts: unknown[]) => [...TASKS_KEY, "home", ...parts];
const homeProjectsKey = (...parts: unknown[]) => [...PROJECTS_KEY, "home", ...parts];

/**
 * Home summaries stay fresh for 30–60 s so moving between Home and other screens does not refetch them; any task /
 * project write in this app invalidates them at once through the module roots above.
 * Home widgets never retry: a module that is not built / enabled answers 404 and the widget shows its empty state. */
export const useMyOpenTasks = (enabled: boolean) => useQuery({ queryKey: homeTasksKey("open"), queryFn: () => service.getMyOpenTasks(8), enabled, retry: false, staleTime: 30_000 });
export const useMyWorkTasks = (params: Record<string, unknown>, enabled: boolean) =>
    useQuery({ queryKey: homeTasksKey("my-work", params), queryFn: () => service.getMyWorkTasks(params), enabled, retry: false, placeholderData: keepPreviousData });
export const useMyProjects = (enabled: boolean) => useQuery({ queryKey: homeProjectsKey("mine"), queryFn: () => service.getMyProjects(5), enabled, retry: false, staleTime: 60_000 });
/** Same key as Projects' `useFavoriteProjects` (one request for the sidebar and Home → Favorites). */
export const useHomeFavoriteProjects = (enabled: boolean) =>
    useQuery({
        queryKey: [...PROJECTS_KEY, "favorites"],
        queryFn: service.getFavoriteProjects,
        select: (res) => (Array.isArray(res) ? res : res.data),
        enabled,
        retry: false,
    });
