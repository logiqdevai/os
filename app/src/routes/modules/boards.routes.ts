/** Addresses of the Boards app. */
export const BoardsRoutes = {
    root: "/boards",
    shared: "/boards/shared",
    spaces: "/boards/spaces",
    space: (id: string) => `/boards/spaces/${id}`,
    trash: "/boards/trash",
    board: (id: string) => `/boards/${id}`,
} as const;
