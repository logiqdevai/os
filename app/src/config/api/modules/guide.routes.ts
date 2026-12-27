/** Guide (product documentation, public) API routes: api/src/modules/help. No login needed. */
export const GuideApiRoutes = {
    categories: "/guide/categories",
    category: (slug: string) => `/guide/categories/${encodeURIComponent(slug)}`,
    articles: "/guide/articles",
    article: (slug: string) => `/guide/articles/${encodeURIComponent(slug)}`,
    articleMarkdown: (slug: string) => `/guide/articles/${encodeURIComponent(slug)}.md`,
    llmsTxt: "/guide/llms.txt",
    llmsFullTxt: "/guide/llms-full.txt",
    skill: "/guide/skill.md",
};
