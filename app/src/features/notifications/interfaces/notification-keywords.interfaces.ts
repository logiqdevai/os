/** 14 §6, 12 §32 — a keyword subscription of the signed-in member. */
export interface NotificationKeyword {
    id: string;
    keyword: string;
    match_whole_word: boolean;
    case_sensitive: boolean;
    is_enabled: boolean;
    /** Paused until this time ("disable temporarily"). */
    disabled_until: string | null;
    /** Matches new messages right now (enabled and not paused). */
    active: boolean;
    created_at: string;
    updated_at: string;
}

export interface NotificationKeywordList {
    data: NotificationKeyword[];
    limit: number;
}

export interface NotificationKeywordDto {
    keyword?: string;
    match_whole_word?: boolean;
    case_sensitive?: boolean;
    is_enabled?: boolean;
    disabled_until?: string | null;
}
