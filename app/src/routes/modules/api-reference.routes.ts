/** Addresses of the public API reference. */
export const ApiReferenceRoutes = {
    root: "/api-reference",
    llms: "/api-reference/llms.txt",
    llmsFull: "/api-reference/llms-full.txt",
    tag: (tag: string) => `/api-reference/${tag}`,
    tagLlms: (tag: string) => `/api-reference/${tag}/llms.txt`,
    operation: (tag: string, operation: string) => `/api-reference/${tag}/${operation}`,
    operationLlms: (tag: string, operation: string) => `/api-reference/${tag}/${operation}/llms.txt`,
} as const;
