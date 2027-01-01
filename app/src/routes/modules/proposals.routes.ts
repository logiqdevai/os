/** Addresses of the Proposals app. */
export const ProposalsRoutes = {
    root: "/proposals",
    newProposal: "/proposals/new",
    proposal: (id: string) => `/proposals/${id}`,
} as const;
