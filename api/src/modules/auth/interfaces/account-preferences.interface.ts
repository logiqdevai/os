export interface AccountPreferencesDto {
    /** Ordered in-app paths of sidebar items (e.g. "/crm/deals"); replaces the whole list. */
    nav_favorites?: string[];
    /** Ordered app ids of the main rail's Favorites group (e.g. "crm"); replaces the whole list. */
    app_favorites?: string[];
}
