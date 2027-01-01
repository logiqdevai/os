export type Schema = Record<string, any>;

export interface ApiReferenceNavOperation { slug: string; method: string; path: string; summary: string; deprecated: boolean }

export interface ApiReferenceNavTag { name: string; slug: string; title: string; description?: string; operations: ApiReferenceNavOperation[] }

export interface ApiReferenceNavSection { title: string; slug: string; description?: string; tags: ApiReferenceNavTag[] }

export interface ApiReferenceNav { title: string; version: string; base_url: string; app_url: string; operation_count: number; sections: ApiReferenceNavSection[] }

export interface ApiReferenceField { name: string; in?: string; required: boolean; description?: string; schema: Schema }

export interface ApiReferenceResponse { status: string; description: string; content_type?: string; schema?: Schema; example?: unknown }

export interface ApiReferenceOperation {
    slug: string; tag: { name: string; slug: string; title: string }; section: { title: string; slug: string };
    method: string; path: string; summary: string; description?: string; deprecated: boolean; operation_id: string;
    auth: { required: boolean; schemes: string[] };
    /** Permission keys the caller needs: `all` of them, `any` one, or `member` (any member of the organization). */
    permissions?: { mode: 'all' | 'any' | 'member'; keys: string[] };
    parameters: { path: ApiReferenceField[]; query: ApiReferenceField[]; header: ApiReferenceField[] };
    request_body?: { required: boolean; content_type: string; schema: Schema; example?: unknown };
    responses: ApiReferenceResponse[];
    base_url: string; url: string; llms_url: string;
    previous?: { slug: string; tag_slug: string; summary: string }; next?: { slug: string; tag_slug: string; summary: string };
}

export interface Entry { tag: ApiReferenceNavTag; section: ApiReferenceNavSection; nav: ApiReferenceNavOperation; op: Schema; index: number }
