/** Addresses of the Docs app. */
export const DocsRoutes = {
    root: "/docs",
    checklists: "/docs/checklists",
    checklist: (id: string) => `/docs/checklists/${id}`,
    checklistRun: (id: string) => `/docs/checklist-runs/${id}`,
    forms: "/docs/forms",
    newForm: "/docs/forms/new",
    form: (id: string) => `/docs/forms/${id}`,
    fillForm: (id: string) => `/docs/forms/${id}/fill`,
    newPage: "/docs/pages/new",
    page: (id: string) => `/docs/pages/${id}`,
    polls: "/docs/polls",
    poll: (id: string) => `/docs/polls/${id}`,
    spaces: "/docs/spaces",
    space: (id: string) => `/docs/spaces/${id}`,
    templates: "/docs/templates",
} as const;
