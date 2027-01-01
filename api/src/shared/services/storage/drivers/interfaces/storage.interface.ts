export interface StoredObject {
    /** Object key inside the provider (never exposed to clients). */
    key: string;
    bucket: string | null;
}
