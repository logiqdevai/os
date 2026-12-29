/** Module 21 Boards — Figma REST import, Plugin API scripts and organization plugins (api/src/modules/boards/board-extensions.controller.ts). */
export const BoardExtensionsApiRoutes = {
    figmaStatus: "/boards/imports/figma/status",
    figmaImport: "/boards/imports/figma",
    plugins: "/boards/plugins",
    pluginStarters: "/boards/plugins/starters",
    pluginStarterInstall: "/boards/plugins/starters/install",
    plugin: (pluginId: string) => `/boards/plugins/${pluginId}`,
    runScript: (boardId: string) => `/boards/${boardId}/scripts/run`,
    runPlugin: (boardId: string, pluginId: string) => `/boards/${boardId}/plugins/${pluginId}/run`,
};
