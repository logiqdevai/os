/** Addresses of the Projects app. */
export const ProjectsRoutes = {
    root: "/projects",
    newProject: "/projects/new",
    settings: "/projects/settings",
    project: (id: string) => `/projects/${id}`,
} as const;
