/** Addresses of the Billing app. */
export const BillingRoutes = {
    root: "/billing",
    customers: "/billing/customers",
    customer: (id: string) => `/billing/customers/${id}`,
    invoices: "/billing/invoices",
    newInvoice: "/billing/invoices/new",
    invoice: (id: string) => `/billing/invoices/${id}`,
    editInvoice: (id: string) => `/billing/invoices/${id}/edit`,
    printInvoice: (id: string) => `/print/invoices/${id}`,
    payments: "/billing/payments",
    payment: (id: string) => `/billing/payments/${id}`,
    subscriptions: "/billing/subscriptions",
    subscription: (id: string) => `/billing/subscriptions/${id}`,
} as const;
