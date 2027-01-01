/** Addresses of the Income & expenses app. */
export const ExpensesRoutes = {
    root: "/expenses",
    approvals: "/expenses/approvals",
    categories: "/expenses/categories",
    claims: "/expenses/claims",
    claim: (id: string) => `/expenses/claims/${id}`,
    imports: "/expenses/imports",
    import: (id: string) => `/expenses/imports/${id}`,
    ledger: "/expenses/ledger",
    newRecord: "/expenses/new",
    record: (id: string) => `/expenses/records/${id}`,
    editRecord: (id: string) => `/expenses/records/${id}/edit`,
    recurring: "/expenses/recurring",
    vendors: "/expenses/vendors",
    vendor: (id: string) => `/expenses/vendors/${id}`,
} as const;
