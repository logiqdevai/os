/** What the service worker (app/public/sw.js) receives. Keep it small: push services cap payloads at ~4 KB. */
export interface PushPayload {
    title: string;
    body: string | null;
    /** In-app path or absolute URL opened on click. */
    url: string;
    /** Notification id: the browser replaces an older notification with the same tag. */
    tag: string;
    organization_id?: string;
    icon?: string | null;
    require_interaction?: boolean;
    silent?: boolean;
}

export interface DeviceResult {
    device_id: string;
    ok: boolean;
    status_code: number | null;
    error: string | null;
    removed: boolean;
}
