export interface OutgoingSms {
    from?: string | null;
    to: string;
    body: string;
    status_callback?: string | null;
}
