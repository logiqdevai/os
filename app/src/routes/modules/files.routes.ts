/** Addresses of the Files app. */
export const FilesRoutes = {
    root: "/files",
    approvals: "/files/approvals",
    document: (id: string) => `/files/documents/${id}`,
} as const;
