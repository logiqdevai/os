/** API reference (public developer docs): api/src/modules/api-reference/api-reference.service.ts. */

/** A JSON schema as the OpenAPI document writes it, with refs resolved (named ones keep their name in `x-ref`). */
export interface ApiSchema {
    type?: string;
    format?: string;
    description?: string;
    nullable?: boolean;
    enum?: (string | number)[];
    default?: unknown;
    example?: unknown;
    minimum?: number;
    maximum?: number;
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    properties?: Record<string, ApiSchema>;
    required?: string[];
    items?: ApiSchema;
    additionalProperties?: ApiSchema | boolean;
    oneOf?: ApiSchema[];
    anyOf?: ApiSchema[];
    allOf?: ApiSchema[];
    "x-ref"?: string;
    "x-circular"?: boolean;
}

export interface ApiNavOperation { slug: string; method: string; path: string; summary: string; deprecated: boolean }
export interface ApiNavTag { name: string; slug: string; title: string; description?: string; operations: ApiNavOperation[] }
export interface ApiNavSection { title: string; slug: string; description?: string; tags: ApiNavTag[] }
export interface ApiReferenceNav { title: string; version: string; base_url: string; app_url: string; operation_count: number; sections: ApiNavSection[] }

export interface ApiField { name: string; in?: string; required: boolean; description?: string; schema: ApiSchema }
export interface ApiResponse { status: string; description: string; content_type?: string; schema?: ApiSchema; example?: unknown }
export interface ApiOperationLink { slug: string; tag_slug: string; summary: string }

export interface ApiOperation {
    slug: string;
    tag: { name: string; slug: string; title: string };
    section: { title: string; slug: string };
    method: string;
    path: string;
    summary: string;
    description?: string;
    deprecated: boolean;
    operation_id: string;
    auth: { required: boolean; schemes: string[] };
    /** Permission keys the caller needs: `all` of them, `any` one, or `member` (any member of the organization). */
    permissions?: { mode: "all" | "any" | "member"; keys: string[] };
    parameters: { path: ApiField[]; query: ApiField[]; header: ApiField[] };
    request_body?: { required: boolean; content_type: string; schema: ApiSchema; example?: unknown };
    responses: ApiResponse[];
    base_url: string;
    url: string;
    llms_url: string;
    previous?: ApiOperationLink;
    next?: ApiOperationLink;
}
