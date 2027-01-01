import { Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Readable } from 'stream';
import { GcsService } from '@/integrations/storage/gcs/services/gcs.service';
import { StorageDriver } from './storage.driver';
import { StoredObject } from './interfaces/storage.interface';

/** Google Cloud Storage driver (platform bucket) through the GCS integration module. */
export class GcsStorageDriver extends StorageDriver {
    readonly name = 'gcs';
    private readonly logger = new Logger(GcsStorageDriver.name);

    constructor(private readonly gcs: GcsService) {
        super();
    }

    async put(key: string, body: Buffer, contentType: string): Promise<StoredObject> {
        const slash = key.lastIndexOf('/');
        let res: Awaited<ReturnType<GcsService['uploadImage']>>;
        try {
            res = await this.gcs.uploadImage({ file: body, filename: key.slice(slash + 1), folder: key.slice(0, slash), contentType });
        } catch (err) {
            // Provider-side failure (credentials, bucket permissions, outage): the caller gets a clear 503, the detail stays in the log.
            this.logger.error(`GCS upload failed for ${key}: ${(err as Error)?.message ?? err}`);
            throw new ServiceUnavailableException({ message: 'File storage is unavailable right now. Please try again later.', code: 'storage_unavailable' });
        }
        return { key: res.path, bucket: res.bucket };
    }

    async getStream(key: string): Promise<Readable> {
        try {
            const res = await this.gcs.downloadImage({ filename: key });
            return Readable.from(res.buffer);
        } catch (err) {
            // GcsService wraps provider errors in a plain Error; the adapter reports a missing object as "File not found".
            if (/File not found|No such object/i.test((err as Error)?.message ?? '')) throw new NotFoundException({ message: 'File content is missing from storage', code: 'file_content_missing' });
            this.logger.error(`GCS download failed for ${key}: ${(err as Error)?.message ?? err}`);
            throw new ServiceUnavailableException({ message: 'File storage is unavailable right now. Please try again later.', code: 'storage_unavailable' });
        }
    }

    async deletePrefix(prefix: string): Promise<number> {
        return this.gcs.deletePrefix(prefix);
    }

    async delete(key: string): Promise<void> {
        try {
            await this.gcs.deleteImage({ filename: key });
        } catch {
            /* already gone */
        }
    }
}
