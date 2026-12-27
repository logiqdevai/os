/** Guide (product documentation) — shapes of api/src/modules/help/help.service.ts. */
export interface GuideArticleListItem {
    slug: string;
    category: string;
    title: string;
    summary: string;
    /** Root-relative Guide path, e.g. /guide/billing/create-an-invoice. */
    path: string;
}

export interface GuideCategory {
    slug: string;
    title: string;
    description: string;
    /** lucide icon name, e.g. "receipt". */
    icon: string;
    module: string | null;
    article_count: number;
    articles: GuideArticleListItem[];
}

export interface GuideSearchResult extends GuideArticleListItem {
    score: number | null;
    snippet: string | null;
}

export interface GuideSearchResponse {
    query: string;
    results: GuideSearchResult[];
}

export interface GuideArticle {
    slug: string;
    title: string;
    summary: string;
    order: number;
    keywords: string[];
    permissions: string[];
    mcp_tools: string[];
    body: string;
    path: string;
    url: string;
    category: { slug: string; title: string };
    headings: { level: number; text: string; id: string }[];
    related: GuideArticleListItem[];
    previous: GuideArticleListItem | null;
    next: GuideArticleListItem | null;
}
