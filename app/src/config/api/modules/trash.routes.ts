/** Shared trash of every app (api/src/modules/trash, api/src/shared/trash). */
export const TrashApiRoutes = {
    list: "/trash",
    empty: "/trash/empty",
    settings: "/trash/settings",
    appSettings: (module: string) => `/trash/settings/${module}`,
    restore: (type: string, id: string) => `/trash/${type}/${id}/restore`,
    item: (type: string, id: string) => `/trash/${type}/${id}`,
};
