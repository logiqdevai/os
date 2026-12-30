import type { ModuleKey } from "@/config/apps/app.types";

/** One record found by the global search (GET /search). */
export interface SearchItem {
    type: string;
    type_label: string;
    id: string;
    title: string;
    subtitle: string | null;
    /** Excerpt around the match when it was in a description or message text. */
    snippet: string | null;
    /** App route of the record. */
    route: string;
    /** The text was the record's id or reference (WEB-12, TCK-104). */
    exact: boolean;
}

export interface SearchGroup {
    module: ModuleKey;
    label: string;
    items: SearchItem[];
    has_more: boolean;
}

export interface SearchResponse {
    q: string;
    groups: SearchGroup[];
    total: number;
}

export interface SearchParams {
    q: string;
    modules?: ModuleKey[];
    limit?: number;
}
