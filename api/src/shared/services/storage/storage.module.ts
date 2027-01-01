import { Module } from '@nestjs/common';
import { GcsIntegrationModule } from '@/integrations/storage/gcs/gcs.module';
import { StorageService, isGcsConfigured } from './storage.service';

/**
 * Object storage for every module that keeps bytes (files, logos, imports, exports).
 * GCS is used only when GCS_PROJECT_ID + GCS_BUCKET_NAME are set; otherwise bytes go to `api/storage/`.
 */
@Module({
    imports: [...(isGcsConfigured() ? [GcsIntegrationModule] : [])],
    providers: [StorageService],
    exports: [StorageService],
})
export class StorageModule { }
