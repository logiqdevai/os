export interface ExportInput {
    scope: 'PAGE' | 'SUBTREE' | 'SPACE';
    page_id?: string;
    space_id?: string;
}

export interface ImportInput {
    space_id: string;
    parent_page_id?: string;
}
