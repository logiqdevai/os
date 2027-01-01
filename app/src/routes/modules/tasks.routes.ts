/** Addresses of the Tasks app. */
export const TasksRoutes = {
    root: "/tasks",
    all: "/tasks/all",
    newTask: "/tasks/new",
    cycles: "/tasks/cycles",
    cycle: (id: string) => `/tasks/cycles/${id}`,
    releases: "/tasks/releases",
    release: (id: string) => `/tasks/releases/${id}`,
    task: (identifier: string) => `/tasks/${identifier}`,
} as const;
