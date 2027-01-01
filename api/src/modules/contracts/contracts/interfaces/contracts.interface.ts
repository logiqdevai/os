export interface SectionSeed {
    key: string;
    title: string;
    body: string | null;
    clause_version_id?: string | null;
    is_appendix?: boolean;
    sort_order: number;
}
