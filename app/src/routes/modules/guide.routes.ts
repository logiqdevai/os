/** Addresses of the public Guide. */
export const GuideRoutes = {
    root: "/guide",
    llms: "/guide/llms.txt",
    llmsFull: "/guide/llms-full.txt",
    createApiKeys: "/guide/admin/create-api-keys",
    article: (slug: string) => `/guide/${slug}`,
    articleLlms: (slug: string) => `/guide/${slug}/llms.txt`,
    helpCenterArticle: (orgSlug: string, slug: string) => `/help/${orgSlug}/articles/${slug}`,
} as const;
