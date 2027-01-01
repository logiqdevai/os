/** Addresses of the Automation app. */
export const AutomationRoutes = {
    root: "/automation",
    events: "/automation/events",
    jobs: "/automation/jobs",
    job: (id: string) => `/automation/jobs/${id}`,
    runs: "/automation/runs",
    run: (id: string) => `/automation/runs/${id}`,
    webhooks: "/automation/webhooks",
    workflows: "/automation/workflows",
    newWorkflow: "/automation/workflows/new",
    workflow: (id: string) => `/automation/workflows/${id}`,
    editWorkflow: (id: string) => `/automation/workflows/${id}/edit`,
} as const;
