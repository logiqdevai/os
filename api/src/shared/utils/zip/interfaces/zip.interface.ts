export interface ZipEntry {
    /** Path inside the archive, forward slashes, no leading slash. Names ending in "/" are folders. */
    name: string;
    data: Buffer;
}
