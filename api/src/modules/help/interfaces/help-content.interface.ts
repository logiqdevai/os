export interface ArticleFrontmatter {
    title: string;
    summary: string;
    order: number;
    keywords: string[];
    permissions: string[];
    mcp_tools: string[];
    related: string[];
}

export interface IndexedDoc {
    id: string;
    /** Weighted term frequencies. */
    tf: Map<string, number>;
    length: number;
}
