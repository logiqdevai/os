import { Readable } from 'stream';

export interface StoredObject {
    /** Object key inside the provider (never exposed to clients). */
    key: string;
    bucket: string | null;
}

/**
 * Storage abstraction (17 §16): the platform's own storage only (GCS, or local disk in development). Every driver stores opaque bytes under a key; the Document record and its
 * permissions stay in this module. Swap drivers without touching the services.
 */
export abstract class StorageDriver {
    abstract readonly name: string;
    abstract put(key: string, body: Buffer, contentType: string): Promise<StoredObject>;
    abstract getStream(key: string): Promise<Readable>;
    abstract delete(key: string): Promise<void>;
    /** Deletes every object under a folder prefix (ends with "/"), e.g. all files of a removed organization. Returns how many. */
    abstract deletePrefix(prefix: string): Promise<number>;
}
