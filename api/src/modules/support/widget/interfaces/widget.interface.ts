export interface WidgetRequestMeta {
    ip?: string | null;
    user_agent?: string | null;
    /** Browser Origin header of the page that embeds the widget. */
    origin?: string | null;
}

/** Visible config keys of SupportChannel.config for widget channels (no secrets are ever stored there). */
export interface WidgetAppearance {
    title?: string;
    welcome_message?: string;
    color?: string;
    position?: 'right' | 'left';
    require_email?: boolean;
}

/** A logged-in user of the embedding app, checked against the channel's identity secret when it has one. */
export interface ResolvedIdentity {
    user_id: string;
    verified: boolean;
    name: string | null;
    email: string | null;
    attributes: Record<string, string | number | boolean | null> | null;
}
