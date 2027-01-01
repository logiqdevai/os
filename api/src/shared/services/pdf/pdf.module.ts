import { Module } from '@nestjs/common';
import { StorageModule } from '@/shared/services/storage/storage.module';
import { PdfService } from './pdf.service';

/** PDF rendering with organization branding. Used by 03, 04 and 08. */
@Module({
    imports: [StorageModule],
    providers: [PdfService],
    exports: [PdfService],
})
export class PdfModule { }
