/** Composio toolkits used by the platform (19 §7). */
export type ComposioToolkit = 'googlecalendar' | 'outlook';

export interface ComposioAccount {
    id: string;
    status: string;
    status_reason?: string | null;
    is_disabled?: boolean;
    toolkit?: { slug: string };
    user_id?: string;
    data?: Record<string, unknown>;
}

export interface ComposioProxyRequest {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    /** Path relative to the toolkit's API base (Google: after /calendar/v3, Microsoft: after /v1.0). */
    endpoint: string;
    query?: Record<string, string | number | boolean | undefined | null>;
    body?: unknown;
    headers?: Record<string, string>;
}
