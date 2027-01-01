export interface PaginationMeta {
    total: number;
    page: number;
    limit: number;
    total_pages: number;
}

/** A page of rows as the API returns it. */
export interface Paginated<T> {
    data: T[];
    pagination: PaginationMeta & { has_next: boolean; has_prev: boolean };
}
