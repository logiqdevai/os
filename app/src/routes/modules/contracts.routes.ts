/** Addresses of the Contracts app. */
export const ContractsRoutes = {
    root: "/contracts",
    newContract: "/contracts/new",
    contract: (id: string) => `/contracts/${id}`,
} as const;
