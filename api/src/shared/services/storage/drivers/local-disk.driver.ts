import { NotFoundException } from '@nestjs/common';
import { createReadStream, promises as fs } from 'fs';
import { dirname, join, resolve, sep } from 'path';
import { Readable } from 'stream';
import { StorageDriver } from './storage.driver';
import { StoredObject } from './interfaces/storage.interface';

/** Local disk driver for development: bytes under `api/storage/` (git-ignored). */
export class LocalDiskStorageDriver extends StorageDriver {
    readonly name = 'local';
    private readonly root = resolve(process.cwd(), 'storage');

    /** Resolve a key inside the root; rejects traversal (`..`, absolute keys). */
    private pathOf(key: string) {
        const full = resolve(join(this.root, key));
        if (!full.startsWith(this.root + sep)) throw new NotFoundException({ message: 'File not found', code: 'file_not_found' });
        return full;
    }

    async put(key: string, body: Buffer): Promise<StoredObject> {
        const full = this.pathOf(key);
        await fs.mkdir(dirname(full), { recursive: true });
        await fs.writeFile(full, body);
        return { key, bucket: null };
    }

    async getStream(key: string): Promise<Readable> {
        const full = this.pathOf(key);
        try {
            await fs.access(full);
        } catch {
            throw new NotFoundException({ message: 'File content is missing from storage', code: 'file_content_missing' });
        }
        return createReadStream(full);
    }

    async deletePrefix(prefix: string): Promise<number> {
        if (!prefix.endsWith('/')) throw new Error('A prefix to delete must end with "/"');
        const dir = this.pathOf(prefix.slice(0, -1));
        const files = await fs.readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
        await fs.rm(dir, { recursive: true, force: true });
        return files.filter((f) => f.isFile()).length;
    }

    async delete(key: string): Promise<void> {
        try {
            await fs.unlink(this.pathOf(key));
        } catch {
            /* already gone */
        }
    }
}
